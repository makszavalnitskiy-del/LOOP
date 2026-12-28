using System;
using System.IO;
using System.Text.Json;
using Loop.Campaign;

var levels = JsonSerializer.Deserialize<CampaignData>(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Campaign.json")),
    new JsonSerializerOptions { IncludeFields = true }).levels;
void Check(bool ok, string error) { if (!ok) throw new Exception(error); }
Check(levels.Length == 20, "incomplete campaign");
ExportChecks.Test();
{
    var play = new Playfield(1080,2337);
    Check(play.Rotated && Math.Abs(play.HalfHeight-2337/360f)<.001f, "rotated camera");
    Check(play.TouchX(1080,2337)==0 && play.TouchY(1080,2337)==0, "portrait origin");
    var run = new Run(levels[7]);
    var drag = new LampDrag();
    float x=run.LightX, y=run.LightY;
    Check(!drag.Begin(1,run,0,x+47,y), "distant press selected lamp");
    Check(drag.Begin(1,run,0,x+15,y+10), "lamp pickup failed");
    Check(!drag.Begin(2,run,0,x,y), "second finger stole the light");
    drag.Move(2,run,0,x+200,y+100);
    drag.Move(1,run,0,x+15,y+10);
    Check(run.LightX==x && run.LightY==y, "tap changed light");
    drag.Move(1,run,0,799,y+10);
    float left=0;
    for (int i=0; i<200; i++) left=drag.Scroll(run,left,800,1f/60);
    Check(left>0 && run.LightX==run.Stage.lampBounds.maxX, "pan right");
    drag.Move(1,run,left,1,y+10);
    for (int i=0; i<200; i++) left=drag.Scroll(run,left,800,1f/60);
    Check(left==0 && run.LightX==run.Stage.lampBounds.minX, "pan left");
    drag.Cancel();
    drag.Move(1,run,left,x+300,y+20);
    Check(!drag.Active && run.LightX==run.Stage.lampBounds.minX, "stale touch");
    Console.WriteLine("PASS rotation, two fingers, tap, edge pan and cancel");
}
int failed = 0;
foreach (var level in levels)
{
    var idle = new Run(level);
    for (int tick=0; tick<=30*60; tick++)
    {
        var bridge = Array.Find(idle.Bridges,b => b.Solid);
        var sensor = Array.Find(idle.Switches,s => s.Done || s.Gate.Open);
        if (bridge!=null || sensor!=null || idle.PortalReady)
        {
            Console.WriteLine($"FAIL idle {level.id} at frame {tick}: {bridge?.Gap.id} {sensor?.Data.id}");
            failed++;
            break;
        }
        idle.Step(1f/60,0);
    }
}
if (failed==0) Console.WriteLine("PASS all 20 levels idle for 30 seconds without automatic bridges, gates or portals");
foreach (var level in levels)
{
    var run = new Run(level);
    try
    {
        void Until(Func<bool> done, int direction, int frames = 1000)
        {
            for (int i=0; i<frames && !done(); i++) run.Step(1f/60, direction);
            Check(done(), $"x={run.X} falls={run.Falls} bridges={run.Crossed} phase={run.Phase}");
        }
        Check(!run.PortalReady && !run.Bridges[0].Solid, "opening is already solved");
        if (level.id == 1) Until(() => run.Falls == 1, 1);
        foreach (var s in run.Switches)
        {
            if (s.Data.requiresJump) continue;
            Check(run.Help(), "sensor hint");
            Until(() => s.Done, 0, 170);
        }
        foreach (var b in run.Bridges)
        {
            Check(run.Help(), "no hint for " + b.Gap.id);
            Until(() => b.Solid, 0, 20);
            if (level.id == 20 && run.Crossed == 1)
                Until(() => run.Switches[1].Gate.Open, 0, 95);
            Until(() => b.Crossed, 1);
            if ((level.id == 2 || level.id == 20) && run.Crossed == 1)
            {
                Until(() => run.Falls == 1, 1);
                Check(run.Crossed == 1, "checkpoint lost");
                if (level.id == 20) Check(run.Phase==2, "memory gate lost");
            }
        }
        if (level.id == 20)
        {
            Until(() => run.X >= 1511, 1);
            run.Jump();
        }
        Until(() => run.Won, 1);
        Check(run.Falls == (level.id == 1 || level.id == 2 || level.id == 20 ? 1 : 0), "unexpected fall");
        Check(run.HasCat == (level.id >= 10), "companion timeline");
        Console.WriteLine($"PASS {level.id} {run.Crossed} bridges {run.Time:F1}s");
    }
    catch(Exception e) { failed++; Console.WriteLine($"FAIL {level.id} {e.Message}"); }
}
foreach (var stage in levels)
{
    try
    {
        foreach (var (w,h) in new[] { (1920,1080), (2337,1080), (1080,2337), (1440,1080), (1080,1440) })
            foreach (int delay in new[] {0, 37, 89, 167})
                Unassisted.CheckRoute(stage, delay, w, h);
        Console.WriteLine($"PASS no hints {stage.id} (5 screen sizes x 4 starts)");
    }
    catch(Exception e) { failed++; Console.WriteLine($"FAIL {e.Message}"); }
}
return failed;
