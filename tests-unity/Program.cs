using System;
using System.IO;
using System.Text.Json;
using Loop.Campaign;

var levels = JsonSerializer.Deserialize<CampaignData>(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Campaign.json")),
    new JsonSerializerOptions { IncludeFields = true }).levels;
void Check(bool ok, string error) { if (!ok) throw new Exception(error); }
Check(levels.Length == 20, "incomplete campaign");
int failed = 0;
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
        Check(!run.Bridges[0].Solid, "opening is already solved");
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
return failed;
