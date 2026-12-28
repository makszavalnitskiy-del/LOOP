using System;
using Loop.Campaign;

// A second set of routes independent of Stage.hints. Only move the player,
// drag the lamp, call Pushi or jump. Observe the actual stage clock.
static class Unassisted
{
    static readonly (int x, int y)[][] Targets = {
        new[] { (140,260) }, new[] { (130,270),(570,265) },
        new[] { (220,245),(696,276) }, new[] { (210,260) },
        new[] { (195,270),(945,240) }, new[] { (245,190),(335,105) },
        new[] { (145,170) }, new[] { (125,180),(740,260) },
        new[] { (210,240) }, new[] { (185,245),(755,210) },
        new[] { (205,220) }, new[] { (230,260),(765,205) },
        new[] { (190,195) }, new[] { (240,270),(755,185) },
        new[] { (180,210),(675,210),(1215,280) }, new[] { (280,275),(780,215) },
        new[] { (185,185),(670,275),(1120,200) }, new[] { (320,290),(840,230) },
        new[] { (210,235),(710,210),(1170,225) }, new[] { (305,255),(815,255) }
    };

    public static void CheckRoute(Stage stage, int delay, int pixelWidth, int pixelHeight)
    {
        const float frame = 1f/60;
        var run = new Run(stage);
        var screen = new Playfield(pixelWidth, pixelHeight);
        var drag = new LampDrag();
        void Check(bool ok, string error)
        {
            if (!ok) throw new Exception($"L{stage.id} {pixelWidth}x{pixelHeight} delay={delay}, t={run.Time:F2} x={run.X:F1} crossed={run.Crossed}: {error}");
        }
        void Step(int move = 0)
        {
            run.Step(frame, move);
            Check(run.Falls == 0, "fall");
        }
        void Wait(Func<bool> done, string reason, int move = 0, int limit = 600)
        {
            while (!done() && limit-- > 0) Step(move);
            Check(done(), reason);
        }
        void Drag(int x, int y)
        {
            // The camera is normally on Arzon. Use the light focus button when
            // the orb is off screen, then drag from its centre in screen pixels.
            float left = screen.Center(run.X,stage.world.width);
            if (run.LightX-left < 28 || run.LightX-left > screen.Width-28)
                left = screen.Center(run.LightX,stage.world.width);
            (float x, float y) Touch(float px, float py)
            {
                float u = (screen.Rotated ? 600-py : px)*screen.Scale;
                float v = screen.PixelHeight-(screen.Rotated ? px : py)*screen.Scale;
                Check(u>=0 && u<=pixelWidth && v>=0 && v<=pixelHeight, "outside display");
                return (screen.TouchX(u,v),screen.TouchY(u,v));
            }
            var finger = Touch(run.LightX-left,run.LightY);
            Check(drag.Begin(2,run,left,finger.x,finger.y), "lamp pickup");
            for (int i = 0; i<300; i++)
            {
                float dx = x-run.LightX, dy = y-run.LightY;
                if (Math.Abs(dx)+Math.Abs(dy) < .1f) break;
                float sx = Math.Clamp(run.LightX-left+Math.Clamp(dx,-12,12),6,screen.Width-6);
                finger = Touch(sx,run.LightY+Math.Clamp(dy,-9,9));
                drag.Move(2,run,left,finger.x,finger.y);
                if (Math.Abs(x-run.LightX)>.1f) left = drag.Scroll(run,left,screen.Width,frame);
                Step();
            }
            drag.Cancel();
            Check(Math.Abs(x-run.LightX)+Math.Abs(y-run.LightY)<.1f, "drag target unreachable");
        }
        for (int i=0; i<delay; i++) Step();
        foreach (var span in run.Bridges)
        {
            Wait(() => run.X >= span.Gap.x-78, "blocked on approach", 1);
            Wait(() => run.Vx == 0, "braking");
            if (stage.id == 16 && run.Crossed == 1)
            {
                Drag(1120, 245);
                Wait(() => run.Switches[0].Done, "frontier sensor");
            }
            if (stage.id == 18 && run.Crossed == 1)
            {
                Check(run.Command(), "send Pushi");
                Wait(() => run.Switches[1].Done, "relay sensor");
            }
            var target = Targets[stage.id-1][run.Crossed];
            Drag(target.x, target.y);
            if (stage.id == 3 && run.Crossed == 0 && span.Solid)
                Wait(() => !span.Solid, "end of first patrol window");
            if ((stage.id == 14 && run.Crossed == 1) || (stage.id == 20 && run.Crossed == 0))
                Wait(() => run.Switches[0].Done, "charge sensor");
            if (run.HasCat && span.Source.Data.Moving)
            {
                Wait(() => run.Time >= run.AnchorReady && span.Solid, "wait for anchor");
                Check(run.Command() && span.Until > run.Time, "anchor");
            }
            Wait(() => span.Solid, "bridge");
            Wait(() => span.Crossed, "crossing", 1);
        }
        if (stage.id == 20)
        {
            Wait(() => run.X >= 1511, "jump zone", 1);
            Check(run.Phase==3 && !run.PortalReady, "portal must wait for the jump");
            run.Jump();
        }
        Wait(() => run.Won, "portal", 1);
        Check(Array.TrueForAll(run.Bodies, b => !b.Frozen), "patrol was frozen");
        Check(run.PortalReady && run.HasCat == (stage.id >= 10), "progress");
    }
}
