using System.Collections.Generic;
using UnityEngine;

namespace Loop.Campaign
{
    // One dynamic mesh per layer. Its geometry and UVs are reused on mobile.
    internal sealed class LoopWorld
    {
        sealed class Layer
        {
            readonly Mesh mesh = new Mesh();
            readonly Material mat;
            readonly List<Vector3> pos = new List<Vector3>(1024);
            readonly List<Vector2> uv = new List<Vector2>(1024);
            readonly List<Vector2> kinds = new List<Vector2>(512);
            readonly List<Color32> colors = new List<Color32>(1024);
            readonly List<int> indices = new List<int>(1536);
            public readonly float Aspect;

            public Layer(Transform parent, string texture, int order, bool fx=false)
            {
                var image = texture == null ? Texture2D.whiteTexture : Resources.Load<Texture2D>("Loop/" + texture);
                Aspect = (float)image.width/image.height;
                if(texture != null) image.wrapMode = TextureWrapMode.Clamp;
                var go = new GameObject(texture ?? "Light");
                go.transform.SetParent(parent, false);
                mesh.MarkDynamic();
                go.AddComponent<MeshFilter>().sharedMesh = mesh;
                mat = new Material(Resources.Load<Shader>(fx ? "Loop/Resonance" : "Loop/Light")) { renderQueue = 3000 + order };
                if (!fx) mat.mainTexture = image;
                go.AddComponent<MeshRenderer>().sharedMaterial = mat;
            }
            public void Animate(float clock) { mat.SetFloat("_Clock", clock); }
            public void Emission(int kind, float x, float y, float w, float h, Color tint)
            {
                Rect(x-w/2,y-h/2,w,h,tint);
                for(int i=0;i<4;i++) kinds.Add(new Vector2(kind,0));
            }
            public void Release() { Object.Destroy(mesh); Object.Destroy(mat); }
            public void Flush()
            {
                mesh.Clear();
                mesh.SetVertices(pos); mesh.SetColors(colors); mesh.SetUVs(0, uv);
                if(kinds.Count>0) mesh.SetUVs(1,kinds);
                kinds.Clear();
                mesh.SetTriangles(indices, 0);
                pos.Clear(); colors.Clear(); uv.Clear(); indices.Clear();
            }
            void Point(Vector2 p, Color c, float u, float v)
            {
                pos.Add(new Vector3(p.x*.01f, -p.y*.01f, 0));
                colors.Add(c); uv.Add(new Vector2(u,v));
            }
            public void Quad(Vector2 a,Vector2 b,Vector2 c,Vector2 d,Color top,Color bottom,float u=1,float v=0)
            {
                int n=pos.Count;
                Point(a,top,0,1); Point(b,top,u,1); Point(c,bottom,u,v); Point(d,bottom,0,v);
                indices.Add(n); indices.Add(n+1); indices.Add(n+2);
                indices.Add(n); indices.Add(n+2); indices.Add(n+3);
            }
            public void Rect(float x,float y,float w,float h,Color c,float u=1,float v=0)
            {
                Quad(new Vector2(x,y),new Vector2(x+w,y),new Vector2(x+w,y+h),new Vector2(x,y+h),c,c,u,v);
            }
            public void Line(float x,float y,float x2,float y2,float width,Color c)
            {
                var a=new Vector2(x,y); var b=new Vector2(x2,y2);
                var n=new Vector2(y-y2,x2-x).normalized*(width*.5f);
                Quad(a+n,b+n,b-n,a-n,c,c);
            }
            public void Oval(float x,float y,float rx,float ry,Color center,Color edge,float inner=0,int steps=32)
            {
                Vector2 v=new Vector2(x,y), p=new Vector2(rx,0);
                for (int i=1;i<=steps;i++)
                {
                    float angle=i*(2*Mathf.PI/steps);
                    var q=new Vector2(rx*Mathf.Cos(angle),ry*Mathf.Sin(angle));
                    Quad(v+p*inner,v+q*inner,v+q,v+p,center,edge);
                    p=q;
                }
            }
        }

        readonly Layer sky, stone, back, hero, cat, front, glow;
        readonly Layer[] layers;
        static readonly Color Ice = new Color(.53f,.95f,1);
        static readonly Color Gold = new Color(1,.83f,.43f);
        static readonly Color Night = new Color(.04f,.09f,.23f);
        static Color Fade(Color c,float a) { c.a=a; return c; }
        static Color Tint(int rgb) => new Color32((byte)(rgb>>16),(byte)(rgb>>8),(byte)rgb,255);
        static float Sin(float v) => Mathf.Sin(v);
        int facing=1;
        public LoopWorld(Transform parent)
        {
            sky=new Layer(parent,"valley",0);
            back=new Layer(parent,null,1);
            stone=new Layer(parent,"stone",2);
            hero=new Layer(parent,"arzon",3);
            cat=new Layer(parent,"pushi",4);
            front=new Layer(parent,null,5);
            glow=new Layer(parent,null,6,true);
            layers=new[]{sky,back,stone,hero,cat,front,glow};
        }

        public void Release() { foreach(var l in layers) l.Release(); }
        public void Draw(Run run,float left,float width,bool dragging)
        {
            var s=run.Stage;
            float t=run.Time, ground=run.Floor;
            Color accent=Tint(s.chapter==4 ? 0xffc882 : s.chapter==3 ? 0xd488ff : s.chapter==2 ? 0xb69bff : 0x7fdfff);
            float span=width+Mathf.Max(0,s.world.width-width)*.18f;
            float w=Mathf.Max(span,600*sky.Aspect);
            sky.Rect(left*.82f-(w-span)/2+Mathf.Min(0,left)*.18f,(600-w/sky.Aspect)*.35f,w,w/sky.Aspect,Color.white);
            back.Rect(left,0,width,600,Fade(accent,.04f));
            for(int i=0;i<57;i++)
            {
                float x=(i*173.7f+42)%(s.world.width+200)+left*.35f-100;
                float y=35+(i*137%451)+Sin(t*.6f+i)*8;
                if(x>left-4 && x<left+width+4) back.Rect(x,y,2,2,Fade(accent,.5f+Sin(i+t)*.36f));
            }
            foreach(var p in s.platforms)
            {
                float stride=104*stone.Aspect;
                for(float dx=0;dx<p.width;dx+=stride)
                {
                    float size=Mathf.Min(stride,p.width-dx);
                    stone.Rect(p.x+dx,p.y,size,p.height,Color.white,size/stride);
                }
                front.Rect(p.x,p.y-1,p.width,2,Fade(Ice,.82f));
            }
            float door=s.portal.x+s.portal.width/2, mid=ground-61;
            glow.Animate(t);
            if(dragging)
            {
                var zone=s.lampBounds;
                Color rim=Fade(Gold,.44f);
                back.Rect(zone.minX,zone.minY,zone.maxX-zone.minX,zone.maxY-zone.minY,Fade(Gold,.035f));
                for(int i=0;i<2;i++)
                {
                    float x=i==0 ? zone.minX : zone.maxX, y=i==0 ? zone.minY : zone.maxY;
                    back.Line(zone.minX,y,zone.maxX,y,1.3f,rim);
                    back.Line(x,zone.minY,x,zone.maxY,1.3f,rim);
                    for(int j=0;j<2;j++) back.Oval(x,j==0?zone.minY:zone.maxY,3,3,Gold,rim);
                }
            }
            bool ready=run.PortalReady;
            Color portal=ready ? accent : Tint(0x736990);
            if(ready) glow.Emission(2,door,mid,126,180,portal);
            back.Oval(door,mid,116,146,Fade(portal,ready?.78f:.34f),Fade(portal,0));
            back.Oval(door,mid,37,59,Night,Fade(portal,.95f));
            for(int i=0;i<4;i++) {
                float a=(i+t*(ready?.72f:.17f))%4;
                back.Oval(door,mid,27+a*5,45+a*5,Fade(portal,1-a*.22f),Fade(ready?Ice:portal,.85f-a*.2f),.965f,56);
            }
            foreach(var b in run.Bridges)
            {
                var c=b.Source;
                float x=c.X,y=c.Y, cw=c.Data.width, ch=c.Data.height;
                Color light=Tint(c.Data.color);
                if(c.Lit)
                {
                    back.Quad(new Vector2(x,y),new Vector2(x+cw,y),new Vector2(c.Right,ground),new Vector2(c.Left,ground),
                        Fade(light,.03f),Fade(light,b.Solid?.34f:.12f));
                    back.Line(run.LightX,run.LightY,x,y,1,Fade(Gold,.65f));
                    back.Line(run.LightX,run.LightY,x+cw,y,1,Fade(Gold,.65f));
                }
                glow.Emission(4,x+cw/2,y+ch/2,cw,ch,light);
                var top=new Vector2(x+cw*.5f,y);
                var l=new Vector2(x,y+ch*.57f); var r=new Vector2(x+cw,y+ch*.57f);
                var bottom=new Vector2(top.x,y+ch); var glint=new Vector2(top.x+cw*.12f,l.y-5);
                back.Oval(top.x,l.y,cw*.83f,ch,Fade(light,.44f),Fade(light,0));
                back.Quad(top,top,glint,l,Color.white,light);
                back.Quad(top,top,r,glint,light,Night);
                back.Quad(l,glint,bottom,bottom,light,Night);
                back.Quad(glint,r,bottom,bottom,Night,light);
                back.Line(l.x,l.y,top.x,y,2,Ice);
                back.Line(top.x,y,r.x,r.y,1.3f,light);
                back.Oval(glint.x,glint.y,4,5,Color.white,Ice);
                if (b.Solid)
                {
                    Color rim=b.Locked || b.Until>t ? Gold : Ice;
                    glow.Emission(3,b.Gap.x+b.Gap.width/2,ground+3,b.Gap.width,27,rim);
                    back.Rect(b.Gap.x,ground,b.Gap.width,16,Fade(light,.73f));
                    back.Rect(b.Gap.x,ground,b.Gap.width,2.4f,rim);
                    back.Rect(b.Gap.x,ground+14,b.Gap.width,2,light);
                    back.Oval(b.Gap.x+Mathf.Repeat(t*110,b.Gap.width),ground,17,5,Color.white,Fade(rim,0));
                }
                else
                {
                    for (float j=b.Gap.x;j<b.End-6;j+=17) back.Rect(j,ground,9,2,Fade(light,.7f));
                    if (b.Coverage>0)
                    {
                        // Keep the outline broken until the whole bridge is walkable.
                        for(float j=b.OverlapStart;j<b.OverlapEnd;j+=12)
                            back.Rect(j,ground-3,Mathf.Min(7,b.OverlapEnd-j),4,Gold);
                    }
                }
            }
            foreach(var b in run.Bodies)
            {
                if (b.Data.type!="barrier" || b.Open) continue;
                Color glow=Tint(b.Data.color);
                back.Rect(b.X,b.Y,b.Data.width,b.Data.height,Fade(glow,.42f));
                for(int i=0;i<3;i++) back.Rect(b.X+i*(b.Data.width-2)/2,b.Y,2,b.Data.height,glow);
            }
            foreach(var sensor in run.Switches)
            {
                var a=sensor.Data;
                float x=a.x+a.width/2,y=a.y+a.height/2;
                back.Oval(x,y,21,21,Night,Night);
                back.Oval(x,y,20,20,Ice,Ice,.92f);
                back.Oval(x,y,3+sensor.Progress*14,3+sensor.Progress*14,Color.white,sensor.Done?Ice:Gold);
                if (a.requiresJump && run.Phase==3 && !sensor.Done)
                {
                    Color cue=sensor.Gate.Open ? Gold : accent;
                    float center=(a.jumpXMin+a.jumpXMax)*.5f, h=ground-24+Sin(t*5)*5;
                    front.Rect(a.jumpXMin,ground-2,a.jumpXMax-a.jumpXMin,4,cue);
                    for(int i=0;i<3;i++)
                    {
                        float px=center+70*(i-1);
                        front.Line(px-8,h+8,px,h,3,cue);
                        front.Line(px,h,px+8,h+8,3,cue);
                    }
                }
            }
            float lx=run.LightX, ly=run.LightY;
            glow.Emission(1,lx,ly,170,170,Gold);
            back.Oval(lx,ly,96,96,Fade(Gold,.62f),Fade(Gold,0));
            back.Oval(lx,ly,23,23,Gold,Gold,.95f);
            back.Oval(lx,ly,16,16,Color.white,Gold);
            back.Oval(lx+31*Sin(t*2),ly+25*Mathf.Cos(t*2),3,3,Color.white,Gold);
            DrawCharacters(run);
            foreach(var layer in layers) layer.Flush();
        }

        void DrawCharacters(Run run)
        {
            float t=run.Time,x=run.X,y=run.Feet;
            if(Mathf.Abs(run.Vx)>1) facing=run.Vx>0?1:-1;
            float stride=run.Grounded ? Sin(t*13)*run.Vx/250 : .7f;
            float bob=run.Grounded?2*Mathf.Abs(stride)+Sin(t*3):0;
            if (run.Grounded) front.Oval(x,run.Floor+3,24,6,Fade(Color.black,.8f),Fade(Color.black,0));
            back.Oval(x,y-48,56,68,Fade(Ice,.45f),Fade(Ice,0));
            back.Line(x,y-51,x-37*facing,y-44+6*Sin(t*5),7,Tint(0x664bbf));
            for(int i=-1;i<=1;i+=2)
            {
                float foot=x+i*(6+stride*7);
                float bottom=y-3-Mathf.Max(0,i*stride*8);
                back.Line(x+i*5,y-23-bob,foot,bottom,9,Night);
                front.Oval(foot+facing*2,bottom,7,3,Night,Tint(0x399dd9));
                float hand=x+i*15-i*stride*6;
                front.Line(x+i*11,y-42-bob,hand,y-26-bob,7,Night);
                front.Line(x+i*14,y-41-bob,hand+i*3,y-26-bob,1.4f,Ice);
                front.Oval(hand,y-26-bob,4,5,Ice,Night);
            }
            hero.Rect(x-facing*31,y-92-bob,62*facing,92,Color.white);
            if(!run.Stage.companionAvailable) return;
            float cx=run.CatX,cy=run.CatY+Sin(t*5)*1.5f;
            if (!run.HasCat) back.Oval(cx,cy,34,40,Gold,Ice,.94f);
            if(Mathf.Abs(cy-run.Floor)<30) front.Oval(cx,run.Floor+2,16,5,Fade(Color.black,.8f),Fade(Color.black,0));
            cat.Rect(cx-23*facing,cy-25,46*facing,50,Color.white);
        }
    }
}
