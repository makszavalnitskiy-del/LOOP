using System;

namespace Loop.Campaign
{
    // One 600-unit-high landscape coordinate system for the camera, IMGUI and input.
    // If the browser stays in portrait, rotate the scene instead of locking the OS.
    public readonly struct Playfield
    {
        public readonly int PixelWidth, PixelHeight;
        public readonly float Scale, Width;
        public readonly bool Rotated;
        public Playfield(int w, int h)
        {
            PixelWidth = Math.Max(1,w);
            PixelHeight = Math.Max(1,h);
            Rotated = PixelHeight > PixelWidth;
            Scale = Math.Min(PixelWidth,PixelHeight) / 600f;
            Width = Math.Max(PixelWidth,PixelHeight) / Scale;
        }
        // Input pixels are measured from bottom left, interface units from top left.
        public float TouchX(float x, float y) => (Rotated ? PixelHeight-y : x) / Scale;
        public float TouchY(float x, float y) => (Rotated ? PixelWidth-x : PixelHeight-y) / Scale;
        public float HalfHeight => (Rotated ? Width : 600) * .005f;
        public float Center(float x, float worldWidth)
        {
            float end = worldWidth-Width;
            return end < 0 ? end*.5f : Math.Max(0, Math.Min(end, x-Width*.5f));
        }
    }

    // Keep the grab point fixed and pan only while dragging against a screen edge.
    public sealed class LampDrag
    {
        int finger = -1;
        float grabX, grabY, startX, startY, x, y;
        bool moved;
        public bool Active => finger >= 0;
        public bool Owns(int id) => id >= 0 && finger == id;
        public void Cancel() { finger = -1; moved = false; }

        public bool Begin(int id, Run run, float left, float px, float py)
        {
            if (Active || id < 0) return false;
            float dx = run.LightX - left - px, dy = run.LightY - py;
            if (dx*dx + dy*dy > 46*46) return false;
            finger = id;
            grabX = dx; grabY = dy;
            x = startX = px; y = startY = py;
            return true;
        }

        public void Move(int id, Run run, float left, float px, float py)
        {
            if (!Owns(id)) return;
            x = px; y = py;
            if (!moved && Math.Abs(px-startX) + Math.Abs(py-startY) < 2) return;
            moved = true;
            run.MoveLight(left+x+grabX, y+grabY);
        }

        public float Scroll(Run run, float left, float width, float dt)
        {
            if (!Active || !moved || width >= run.Stage.world.width) return left;
            const float edge = 56;
            float rate = x < edge ? (x-edge)/edge : x > width-edge ? (x-width+edge)/edge : 0;
            if (rate == 0) return left;
            var bounds = run.Stage.lampBounds;
            float limit = rate < 0 ? Math.Max(0, bounds.minX-edge)
                : Math.Min(run.Stage.world.width-width, bounds.maxX+edge-width);
            float step = Math.Min(.05f, dt)*480*Math.Min(1,Math.Abs(rate));
            float next = left + Math.Sign(rate)*Math.Min(step,Math.Max(0,Math.Sign(rate)*(limit-left)));
            if (next != left) run.MoveLight(next+x+grabX,y+grabY);
            return next;
        }
    }
}
