param(
    [Parameter(Mandatory=$true)][string]$Src,
    [Parameter(Mandatory=$true)][string]$Dst,
    [int]$MaxHeight = 1100
)

Add-Type -AssemblyName System.Drawing

$code = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class SpritePrep {
    private static bool IsNearWhite(byte r, byte g, byte b) {
        int max = Math.Max(r, Math.Max(g, b));
        int min = Math.Min(r, Math.Min(g, b));
        return r >= 232 && g >= 232 && b >= 226 && (max - min) <= 20;
    }

    public static string Process(string srcPath, string dstPath, int maxHeight) {
        using (var orig = new Bitmap(srcPath)) {
            int w = orig.Width;
            int h = orig.Height;
            if (h > maxHeight) {
                w = (int)Math.Round(w * ((double)maxHeight / h));
                h = maxHeight;
            }
            using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
                using (var g = Graphics.FromImage(bmp)) {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.SmoothingMode = SmoothingMode.HighQuality;
                    g.DrawImage(orig, 0, 0, w, h);
                }

                var rect = new Rectangle(0, 0, w, h);
                var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
                int stride = data.Stride;
                byte[] buf = new byte[stride * h];
                Marshal.Copy(data.Scan0, buf, 0, buf.Length);

                byte[] visited = new byte[w * h];
                byte[] isBg = new byte[w * h];
                var q = new Queue<int>();

                Action<int, int> trySeed = (x, y) => {
                    int idx = y * w + x;
                    if (visited[idx] != 0) return;
                    int off = y * stride + x * 4;
                    if (IsNearWhite(buf[off + 2], buf[off + 1], buf[off])) {
                        visited[idx] = 1;
                        isBg[idx] = 1;
                        q.Enqueue(idx);
                    }
                };

                for (int x = 0; x < w; x++) { trySeed(x, 0); trySeed(x, h - 1); }
                for (int y = 0; y < h; y++) { trySeed(0, y); trySeed(w - 1, y); }

                int[] dx = { -1, 1, 0, 0 };
                int[] dy = { 0, 0, -1, 1 };
                while (q.Count > 0) {
                    int cur = q.Dequeue();
                    int cx = cur % w;
                    int cy = cur / w;
                    for (int k = 0; k < 4; k++) {
                        int nx = cx + dx[k];
                        int ny = cy + dy[k];
                        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                            int nidx = ny * w + nx;
                            if (visited[nidx] == 0) {
                                int off = ny * stride + nx * 4;
                                if (IsNearWhite(buf[off + 2], buf[off + 1], buf[off])) {
                                    visited[nidx] = 1;
                                    isBg[nidx] = 1;
                                    q.Enqueue(nidx);
                                }
                            }
                        }
                    }
                }

                int minX = w, minY = h, maxX = 0, maxY = 0;
                for (int y = 0; y < h; y++) {
                    for (int x = 0; x < w; x++) {
                        int idx = y * w + x;
                        int off = y * stride + x * 4;
                        if (isBg[idx] != 0) {
                            buf[off + 3] = 0;
                        } else {
                            bool touchBg = false;
                            for (int k = 0; k < 4; k++) {
                                int nx = x + dx[k];
                                int ny = y + dy[k];
                                if (nx >= 0 && nx < w && ny >= 0 && ny < h && isBg[ny * w + nx] != 0) {
                                    touchBg = true;
                                    break;
                                }
                            }
                            if (touchBg) {
                                byte r = buf[off + 2], g2 = buf[off + 1], b = buf[off];
                                int lum = (r * 299 + g2 * 587 + b * 114) / 1000;
                                if (lum > 205) {
                                    int na = Math.Max(35, (255 * (255 - lum)) / 52);
                                    buf[off + 3] = (byte)Math.Min((int)buf[off + 3], na);
                                }
                            }
                            if (buf[off + 3] > 20) {
                                if (x < minX) minX = x;
                                if (x > maxX) maxX = x;
                                if (y < minY) minY = y;
                                if (y > maxY) maxY = y;
                            }
                        }
                    }
                }

                Marshal.Copy(buf, 0, data.Scan0, buf.Length);
                bmp.UnlockBits(data);

                int pad = 10;
                int x0 = Math.Max(0, minX - pad);
                int y0 = Math.Max(0, minY - pad);
                int x1 = Math.Min(w - 1, maxX + pad);
                int y1 = Math.Min(h - 1, maxY + pad);
                int cw = Math.Max(1, x1 - x0 + 1);
                int ch = Math.Max(1, y1 - y0 + 1);

                using (var cropped = bmp.Clone(new Rectangle(x0, y0, cw, ch), PixelFormat.Format32bppArgb)) {
                    string dir = System.IO.Path.GetDirectoryName(dstPath);
                    if (!string.IsNullOrEmpty(dir)) System.IO.Directory.CreateDirectory(dir);
                    cropped.Save(dstPath, ImageFormat.Png);
                }
                return cw + "x" + ch;
            }
        }
    }
}
"@

Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
$dim = [SpritePrep]::Process($Src, $Dst, $MaxHeight)
$kb = [Math]::Round((Get-Item $Dst).Length / 1024, 1)
Write-Output "OK: $Dst ($dim, $kb KB)"
