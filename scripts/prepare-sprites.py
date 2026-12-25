"""
花园巡防官 · 角色立绘批量白底去背与轻量化脚本（零 AI 消耗，可批量处理全部 19 名角色）
原理：从图像四边向外围纯白/近白背景执行 BFS 泛洪，配合边缘平滑羽化（anti-alias），
      保证绝不误抠角色眼白、白发、皮肤高光或白色衣领。

用法：
  python prepare-sprites.py <输入图片> <输出PNG>
"""
import sys
from collections import deque
from pathlib import Path
from PIL import Image


def remove_white_bg_flood(src_path: Path, dst_path: Path, max_height: int = 1100):
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    if h > max_height:
        new_w = int(round(w * (max_height / h)))
        img = img.resize((new_w, max_height), Image.Resampling.LANCZOS)
        w, h = img.size

    px = img.load()
    visited = bytearray(w * h)
    is_bg = bytearray(w * h)

    def is_near_white(r, g, b):
        # 严格判定外围白/微灰白背景，避免穿透银发或肤色
        return r >= 232 and g >= 232 and b >= 228 and (max(r, g, b) - min(r, g, b) <= 18)

    q = deque()
    # 从四条边框播种
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y]
                if is_near_white(r, g, b):
                    visited[idx] = 1
                    is_bg[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y]
                if is_near_white(r, g, b):
                    visited[idx] = 1
                    is_bg[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    r, g, b, _ = px[nx, ny]
                    if is_near_white(r, g, b):
                        visited[nidx] = 1
                        is_bg[nidx] = 1
                        q.append((nx, ny))

    # 清除背景像素，并对紧邻背景的 1px 浅色毛边做柔化半透明抗锯齿
    for y in range(h):
        row = y * w
        for x in range(w):
            if is_bg[row + x]:
                px[x, y] = (255, 255, 255, 0)
            else:
                # 检查 4 邻域是否有背景像素
                touch_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and is_bg[ny * w + nx]:
                        touch_bg = True
                        break
                if touch_bg:
                    r, g, b, a = px[x, y]
                    lum = (r * 299 + g * 587 + b * 114) // 1000
                    if lum > 210:
                        # 轻微羽化白边
                        new_a = max(40, int(255 * (255 - lum) / 48))
                        px[x, y] = (r, g, b, min(a, new_a))

    # 紧裁透明留白（保留 8px 安全边）
    bbox = img.getbbox()
    if bbox:
        x0, y0, x1, y1 = bbox
        x0 = max(0, x0 - 8)
        y0 = max(0, y0 - 8)
        x1 = min(w, x1 + 8)
        y1 = min(h, y1 + 8)
        img = img.crop((x0, y0, x1, y1))

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst_path, format="PNG", optimize=True)
    print(f"OK: {dst_path.name} -> {img.size[0]}x{img.size[1]} ({dst_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python prepare-sprites.py <src> <dst>")
        sys.exit(1)
    remove_white_bg_flood(Path(sys.argv[1]), Path(sys.argv[2]))
