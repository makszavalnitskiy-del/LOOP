using System;

namespace Loop.Campaign
{
    // One world unit in the data equals 1/100 of a Unity unit. Y runs down from the sky.
    [Serializable] public class CampaignData { public Stage[] levels; }
    [Serializable] public class Point { public float x, y; }
    [Serializable] public class Limits { public float minX, maxX, minY, maxY; }
    [Serializable] public class Terrain { public float width, height, groundY; }
    [Serializable] public class Box : Point { public float width, height; public string id, bridgeId; }
    [Serializable] public class Patrol { public string axis; public float min, max, speed, start, direction; }
    [Serializable] public class Obstacle : Box
    {
        public string type, gapId, sensorId;
        public int color;
        public Patrol patrol;
        public bool Moving => patrol != null && patrol.speed > 0;
    }
    [Serializable] public class Sensor : Box
    {
        public string crystalId, targetObstacleId;
        public float requiredHold, jumpXMin, jumpXMax;
        public bool requiresCompanion, requiresJump, holdToMaintain;
    }
    [Serializable] public class Hint : Point { public string sensorId, gapId, crystalId; }
    [Serializable] public class Story { public string title, subtitle, description, lore; public string[] texts; }
    [Serializable] public class Stage
    {
        public int id, chapter, parTimeSec;
        public Terrain world;
        public Box[] platforms, gaps;
        public Obstacle[] obstacles;
        public Sensor[] sensors;
        public Hint[] hints;
        public Box portal;
        public Point playerStart, lampStart;
        public Limits lampBounds;
        public bool companionAvailable;
        public Story ru, en;
    }

    public sealed class MovingBody
    {
        public readonly Obstacle Data;
        public float X, Y, Left, Right;
        public bool Lit, Frozen, Open;
        float direction;
        public MovingBody(Obstacle data) { Data = data; Reset(); }
        public void Reset()
        {
            X = Data.x; Y = Data.y; Frozen = false;
            direction = Data.Moving ? Data.patrol.direction : 0;
        }
        public void Step(float dt)
        {
            if (!Data.Moving || Frozen) return;
            Patrol p = Data.patrol;
            float v = (p.axis == "x" ? X : Y) + p.speed * direction * dt;
            if (v >= p.max || v <= p.min) direction = v >= p.max ? -1 : 1;
            v = Math.Max(p.min, Math.Min(p.max, v));
            if (p.axis == "x") X = v; else Y = v;
        }
        public void Project(float lx, float ly, float floor)
        {
            Lit = ly < Y - 0.001f;
            if (!Lit) { Left = Right = X; return; }
            float near = (floor - ly) / (Y - ly), far = (floor - ly) / (Y + Data.height - ly);
            float a = X - lx, b = a + Data.width;
            Left = lx + Math.Min(a * near, a * far);
            Right = lx + Math.Max(b * near, b * far);
        }
        // Intersect the convex shadow with the sensor's vertical interval before testing X.
        public bool Covers(Sensor s, float floor)
        {
            if (!Lit || s.y > floor || s.y + s.height < Y) return false;
            float t0 = Math.Max(0, (s.y - Y) / (floor - Y));
            float t1 = Math.Min(1, (s.y + s.height - Y) / (floor - Y));
            float edge = X + Data.width;
            return X + Math.Min((Left-X)*t0, (Left-X)*t1) <= s.x + s.width &&
                   edge + Math.Max((Right-edge)*t0, (Right-edge)*t1) >= s.x;
        }
    }

    public sealed class SpanState
    {
        public Box Gap;
        public MovingBody Source;
        public bool Locked, Solid, Entered, Crossed;
        public float Until;
        public float End => Gap.x + Gap.width;
        public float OverlapStart => Math.Max(Gap.x,Source.Left);
        public float OverlapEnd => Math.Min(End,Source.Right);
        public float Coverage => Solid ? 1 : Math.Max(0,OverlapEnd-OverlapStart)/Gap.width;
    }

    public sealed class SwitchState
    {
        public Sensor Data;
        public MovingBody Gate;
        public float Progress;
        public bool Done;
    }

    // The Unity player and the command-line regression suite step the same simulation.
    public sealed class Run
    {
        public readonly Stage Stage;
        public readonly MovingBody[] Bodies;
        public readonly SpanState[] Bridges;
        public readonly SwitchState[] Switches;
        public float X, Feet, Vx, Vy, LightX, LightY, CatX, CatY, Time, AnchorReady;
        public int Crossed, Falls;
        public bool Grounded, HasCat, Won;
        public float Floor => Stage.world.groundY;
        public int Phase => Stage.id != 20 ? 0 : !Switches[0].Done ? 1 : Crossed < 2 ? 2 : 3;
        public bool PortalReady => Crossed == Bridges.Length && Array.TrueForAll(Switches, s => s.Done);
        public int Stars => Time <= Stage.parTimeSec * .72f ? 3 : Time <= Stage.parTimeSec ? 2 : 1;
        public event Action<string> Cue;
        float spawn, savedX, savedY, coyote, jumpBuffer;
        int savedCount;
        readonly bool[] savedSwitches;
        SwitchState relay;
        SpanState anchor;
        public Run(Stage stage, bool rescued = false)
        {
            Stage = stage;
            Bodies = Array.ConvertAll(stage.obstacles, item => new MovingBody(item));
            Bridges = Array.ConvertAll(stage.gaps, gap => new SpanState {
                Gap = gap, Source = Array.Find(Bodies, b => b.Data.bridgeId == gap.bridgeId && b.Data.type == "crystal")
                    ?? throw new InvalidOperationException(gap.id)
            });
            Switches = Array.ConvertAll(stage.sensors, s => new SwitchState {
                Data = s, Gate = Array.Find(Bodies, b => b.Data.id == s.targetObstacleId)
                    ?? throw new InvalidOperationException(s.id)
            });
            savedSwitches = new bool[Switches.Length];
            HasCat = stage.companionAvailable && (stage.id > 10 || rescued);
            spawn = stage.playerStart.x;
            savedX = stage.lampStart.x; savedY = stage.lampStart.y;
            Respawn();
        }

        public void MoveLight(float x, float y)
        {
            var b = Stage.lampBounds;
            LightX = Math.Max(b.minX, Math.Min(b.maxX, x));
            LightY = Math.Max(b.minY, Math.Min(b.maxY, y));
            UpdateLight();
        }

        void UpdateLight()
        {
            foreach (var b in Bridges)
            {
                var c = b.Source;
                c.Project(LightX, LightY, Floor);
                bool covered = c.Lit && c.Left <= b.Gap.x + 1 && c.Right >= b.End - 1;
                if (covered && Bridges.Length > 1 && !c.Data.Moving) b.Locked = true;
                bool next = covered || b.Locked || Time < b.Until;
                if (next && !b.Solid) Cue?.Invoke("playBridge");
                b.Solid = next;
            }
        }

        public bool Command()
        {
            if (!HasCat) return false;
            foreach (var s in Switches)
                if (s.Data.requiresCompanion && !s.Done) { relay = s; return true; }
            if (Time < AnchorReady) return false;
            foreach (var b in Bridges)
            {
                if (!b.Solid || b.Crossed || !b.Source.Data.Moving || Math.Abs(X - b.Gap.x) > 560) continue;
                anchor = b; b.Until = Time + 5.2f; AnchorReady = Time + 6.5f;
                Cue?.Invoke("playBridgeLock"); return true;
            }
            return false;
        }

        public bool Help()
        {
            foreach (var s in Switches)
            {
                if (s.Done || (s.Data.requiresJump && Crossed < 1)) continue;
                if (s.Data.requiresCompanion) return Command();
                return Aim(Array.Find(Stage.hints, h => h.sensorId == s.Data.id));
            }
            if (Crossed >= Bridges.Length) return false;
            return Aim(Array.Find(Stage.hints, h => h.gapId == Bridges[Crossed].Gap.id));
        }

        public bool Aim(Hint hint)
        {
            if (hint == null) return false;
            foreach (var b in Bridges)
                if (b.Gap.id == hint.gapId || b.Source.Data.id == hint.crystalId)
                {
                    b.Source.Reset();
                    b.Source.Frozen = true;
                }
            MoveLight(hint.x, hint.y);
            return true;
        }

        void Sensors(float dt)
        {
            if (!HasCat && Stage.companionAvailable && X > 660)
            {
                HasCat = true; Cue?.Invoke("playCrystal");
            }
            if (HasCat)
            {
                float tx = X-52, ty = Feet-24;
                if (relay != null) { tx = relay.Data.x + relay.Data.width/2; ty = relay.Data.y + relay.Data.height/2; }
                else if (anchor != null && anchor.Until > Time) { tx = anchor.Gap.x + anchor.Gap.width/2; ty = Floor-42; }
                CatX += (tx-CatX)*Math.Min(1, dt*8);
                CatY += (ty-CatY)*Math.Min(1, dt*9);
            }
            foreach (var s in Switches)
            {
                if (s.Done) continue;
                var d = s.Data;
                bool hit = false;
                if (d.requiresCompanion)
                    hit = relay == s && Math.Abs(CatX-d.x-d.width/2)<25 && Math.Abs(CatY-d.y-d.height/2)<25;
                else foreach (var b in Bridges)
                    if ((string.IsNullOrEmpty(d.crystalId) || b.Source.Data.id == d.crystalId) && b.Source.Covers(d, Floor))
                        hit = true;
                s.Progress = hit ? Math.Min(1, s.Progress + dt*1000/d.requiredHold) : 0;
                bool live = s.Progress >= 1;
                s.Done = live && (!d.requiresJump || (Vy < -80 && X >= d.jumpXMin && X <= d.jumpXMax));
                s.Gate.Open = live || s.Done;
                if (s.Done)
                {
                    if (relay == s) relay = null;
                    Cue?.Invoke("playCrystal");
                }
            }
        }

        public void Respawn()
        {
            X = spawn; Feet = Floor; Vx = Vy = jumpBuffer = coyote = 0;
            Grounded = true; Crossed = savedCount;
            relay = null; anchor = null; AnchorReady = 0;
            CatX = HasCat ? X-52 : 760; CatY = Floor-24;
            foreach (var b in Bodies) b.Reset();
            for (int i=0; i<Bridges.Length; i++)
            {
                var b = Bridges[i];
                b.Crossed = i < savedCount;
                b.Locked = b.Crossed && !b.Source.Data.Moving;
                b.Entered = false; b.Until = 0;
            }
            for (int i=0; i<Switches.Length; i++)
            {
                var s = Switches[i];
                s.Done = s.Gate.Open = savedSwitches[i]; s.Progress = s.Done ? 1 : 0;
            }
            MoveLight(savedX, savedY);
        }

        public void Jump() { jumpBuffer = .145f; }
        public void Step(float dt, int move)
        {
            if (Won) return;
            Time += dt;
            foreach (var b in Bodies) b.Step(dt);
            UpdateLight();
            if (Grounded) coyote = .10f;
            if (jumpBuffer > 0 && coyote > 0)
            {
                Vy = -440; Grounded = false; coyote = jumpBuffer = 0;
                Cue?.Invoke("playJump");
            }
            jumpBuffer -= dt; coyote -= dt;
            Sensors(dt);
            float accel = (move == 0 ? 1850 : 1450)*dt;
            Vx += Math.Max(-accel, Math.Min(accel, move*250 - Vx));
            float next = Math.Max(14, Math.Min(Stage.world.width-14, X + Vx*dt));
            foreach (var b in Bodies)
            {
                if (b.Data.type != "barrier" || b.Open || Feet <= b.Y || Feet-38 >= b.Y + b.Data.height) continue;
                if (X+14 <= b.X && next+14 >= b.X) { next = b.X-14; Vx = 0; }
                if (X-14 >= b.X+b.Data.width && next-14 <= b.X+b.Data.width) { next = b.X+b.Data.width+14; Vx = 0; }
            }
            X = next;
            bool surface = true;
            SpanState underfoot = null;
            foreach (var b in Bridges)
            {
                if (X > b.Gap.x + 14 && X < b.End - 14)
                {
                    surface = b.Solid;
                    underfoot = b;
                }
                if (X < b.Gap.x && !b.Crossed) b.Entered = false;
            }
            float old = Feet;
            Vy = Math.Min(900, Vy + 1050*dt);
            Feet += Vy*dt;
            Grounded = surface && old <= Floor && Feet >= Floor;
            if (Grounded)
            {
                Feet = Floor; Vy = 0;
                if (underfoot != null) underfoot.Entered = true;
            }
            if (Feet > Stage.world.height+12)
            {
                Falls++; Cue?.Invoke("playDeath"); Respawn(); return;
            }
            if (Grounded && Crossed < Bridges.Length)
            {
                var b = Bridges[Crossed];
                if (X >= b.End+14 && b.Entered)
                {
                    b.Crossed = true; Crossed++;
                    savedCount = Crossed; spawn = b.End+30;
                    savedX = LightX; savedY = LightY;
                    for (int i=0; i<Switches.Length; i++)
                        savedSwitches[i] = Switches[i].Done && !Switches[i].Data.holdToMaintain;
                    Cue?.Invoke("playCrystal");
                }
                else if (X >= b.End+14 && !b.Entered)
                {
                    Falls++; Cue?.Invoke("playDeath"); Respawn(); return;
                }
            }
            if (X >= Stage.portal.x-14 && X < Stage.portal.x+Stage.portal.width+14 &&
                Feet >= Stage.portal.y && PortalReady)
            {
                Won = true;
                Cue?.Invoke(Stage.id == 20 ? "playFinale" : "playTeleport");
            }
        }
    }
}
