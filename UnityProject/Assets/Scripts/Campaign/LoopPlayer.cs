using System;
using UnityEngine;
using Loop.UnityGame;
using System.Runtime.InteropServices;

namespace Loop.Campaign
{
    // One playable scene loads each stage without reloading the WebGL player.
    public sealed class LoopPlayer : MonoBehaviour
    {
        enum Page { Home, Levels, Playing, Pause, Result }
        enum Key { None, Play, Levels, Home, Next, Repeat, Pause, Resume, Hint, Focus, Left, Right, Jump, Cat, Language, Sound, Stage }
        struct Button { public Key key; public Rect box; public int index; }
        readonly Button[] buttons = new Button[32];
        int buttonCount;
        int leftId=-1, rightId=-1;
        readonly LampDrag drag = new LampDrag();
        Playfield field;
        const int Mouse = 100000;
        const float Frame = 1f/60;
        Page page;
        Texture2D title;
        LevelProgressionSave save;
        CampaignData campaign;
        Run run;
        GameObject scenery;
        LoopWorld world;
        Camera view;
        GUIStyle style;
        Font font;
        bool english, focusLamp, muted, drawing;
        float offset, accumulator, scale, width, safe, bottom;
        string notice;
        float noticeUntil;
        static readonly Color Ink = new Color(.033f,.054f,.15f,.93f);
        static readonly Color Ice = new Color(.54f,.91f,1);
        static readonly Color Gold = new Color(1,.83f,.5f);

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void LoopSound(string name, float value);
        [DllImport("__Internal")] static extern int LoopLastLevel();
        [DllImport("__Internal")] static extern int LoopStars(int level);
        [DllImport("__Internal")] static extern float LoopInset(int edge);
#endif
        void Sound(string name, float value=0)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            LoopSound(name,value);
#endif
        }

        string T(string ru,string en) => english ? en : ru;
        void Awake()
        {
            Application.targetFrameRate = 60;
#if !UNITY_WEBGL && !UNITY_EDITOR
            Screen.orientation = ScreenOrientation.LandscapeLeft;
#endif
            campaign=JsonUtility.FromJson<CampaignData>(Resources.Load<TextAsset>("Loop/Campaign").text);
            if(campaign.levels.Length!=20) throw new InvalidOperationException("Missing stages");
            font=Resources.Load<Font>("Loop/Nunito");
            title=Resources.Load<Texture2D>("Loop/title");
            english=PlayerPrefs.GetInt("loop.en",0)==1;
            muted=PlayerPrefs.GetInt("loop.mute",0)==1;
            Sound("setMuted",muted?1:0);
            save=gameObject.AddComponent<LevelProgressionSave>();
#if UNITY_WEBGL && !UNITY_EDITOR
            if(PlayerPrefs.GetInt("loop.import",0)==0)
            {
                int unlocked=Mathf.Clamp(LoopLastLevel()-1,0,19);
                if(unlocked>save.HighestUnlocked) save.CompleteLevel(unlocked-1);
                for(int i=1;i<=20;i++) SetStars(i,Mathf.Clamp(LoopStars(i),0,3));
                PlayerPrefs.SetInt("loop.import",1); PlayerPrefs.Save();
            }
#endif
            view=gameObject.AddComponent<Camera>();
            view.orthographic=true;
            view.orthographicSize=3;
            view.clearFlags=CameraClearFlags.SolidColor;
            view.backgroundColor=Ink;
            scenery=new GameObject("Cycle");
            world=new LoopWorld(scenery.transform);
            scenery.SetActive(false);
            Measure();
        }
        void Measure()
        {
            bool resized=field.PixelWidth!=Screen.width || field.PixelHeight!=Screen.height;
            field=new Playfield(Screen.width,Screen.height);
            scale=field.Scale; width=field.Width;
            var area=Screen.safeArea;
            float l=area.xMin, r=Screen.width-area.xMax, b=area.yMin, t=Screen.height-area.yMax;
#if UNITY_WEBGL && !UNITY_EDITOR
            l=Mathf.Max(l,LoopInset(0)*Screen.width);
            r=Mathf.Max(r,LoopInset(1)*Screen.width);
            b=Mathf.Max(b,LoopInset(2)*Screen.height);
            t=Mathf.Max(t,LoopInset(3)*Screen.height);
#endif
            safe=(field.Rotated ? Mathf.Max(t,b) : Mathf.Max(l,r))/scale+14;
            bottom=Mathf.Max(14,(field.Rotated ? l : b)/scale+6);
            if (!resized) return;
            view.orthographicSize=field.HalfHeight;
            view.transform.rotation=Quaternion.Euler(0,0,field.Rotated?90:0);
            ReleaseControls();
            if(run!=null && scenery.activeSelf) Render(true);
        }
        int Stars(int level) => PlayerPrefs.GetInt("loop.stars."+level,0);
        void SetStars(int level,int n) => PlayerPrefs.SetInt("loop.stars."+level,Mathf.Max(Stars(level),n));

        void Load(int index)
        {
            if(!save.IsUnlocked(index)) return;
            run=new Run(campaign.levels[index],PlayerPrefs.GetInt("loop.cat")==1);
            run.Cue += cue => Sound(cue);
            Sound("setLevelAtmosphere",index);
            Sound("startAmbient");
            accumulator=0; focusLamp=false; notice=null;
            scenery.SetActive(true);
            Switch(Page.Playing);
            Render(true);
        }
        void Switch(Page target)
        {
            page=target;
            ReleaseControls();
            Sound("setFocusGain",target==Page.Pause?.18f:1);
            if(page==Page.Home || page==Page.Levels) scenery.SetActive(false);
        }
        void ReleaseControls()
        {
            leftId=rightId=-1;
            if(drag.Active) { drag.Cancel(); Sound("stopLampFeedback"); }
        }
        void Note(string label) { notice=label; noticeUntil=run.Time+2.6f; }

        void Press(Button b,int id)
        {
            switch(b.key)
            {
                case Key.Play: Load(save.HighestUnlocked); break;
                case Key.Stage: Load(b.index); break;
                case Key.Home: Switch(Page.Home); break;
                case Key.Levels: Switch(Page.Levels); break;
                case Key.Pause: Switch(Page.Pause); break;
                case Key.Resume: Switch(Page.Playing); break;
                case Key.Repeat: Load(run.Stage.id-1); break;
                case Key.Next: if(run.Stage.id<20) Load(run.Stage.id); else Switch(Page.Home); break;
                case Key.Left: leftId=id; break;
                case Key.Right: rightId=id; break;
                case Key.Jump: run.Jump(); break;
                case Key.Cat:
                    if(run.Command()) Note(T("Пуши помогает","Pushi is helping"));
                    else if(run.Time<run.AnchorReady) Note(T("Пуши восстанавливает силы","Pushi is recharging"));
                    else Note(T("Подойди к светящемуся мосту","Move closer to a glowing bridge"));
                    break;
                case Key.Focus: if(!drag.Active) focusLamp=!focusLamp; break;
                case Key.Hint:
                    if(drag.Active) break;
                    if(run.Phase==3 && !run.Switches[1].Done)
                    {
                        run.Help();
                        Note(T("Прыгни над золотыми стрелками","Jump over the gold arrows"));
                    }
                    else if(!run.Help()) Note(T("Иди к порталу","Walk to the portal"));
                    else Note(T("Дождись свечения и переходи","Wait for the light, then cross"));
                    break;
                case Key.Language:
                    english=!english; PlayerPrefs.SetInt("loop.en",english?1:0); PlayerPrefs.Save(); break;
                case Key.Sound:
                    muted=!muted; PlayerPrefs.SetInt("loop.mute",muted?1:0); PlayerPrefs.Save();
                    Sound("setMuted",muted?1:0); break;
            }
        }
        void Pointer(int id, Vector2 pixel, bool down, bool end, bool canceled=false)
        {
            Vector2 p=new Vector2(field.TouchX(pixel.x,pixel.y),field.TouchY(pixel.x,pixel.y));
            if(down)
            {
                for(int i=0;i<buttonCount;i++) if(buttons[i].box.Contains(p))
                {
                    Press(buttons[i],id); return;
                }
                if(page==Page.Playing && drag.Begin(id,run,offset,p.x,p.y)) Sound("beginLampFeedback");
            }
            if(!canceled && page==Page.Playing) drag.Move(id,run,offset,p.x,p.y);
            if(!end) return;
            if(id==leftId) leftId=-1;
            if(id==rightId) rightId=-1;
            if(drag.Owns(id)) { drag.Cancel(); Sound("stopLampFeedback"); }
        }

        void Update()
        {
            Measure();
            buttonCount=0; Layout();
            Page previous=page;
            for(int i=0;i<Input.touchCount && page==previous;i++)
            {
                Touch t=Input.GetTouch(i);
                bool cancel=t.phase==TouchPhase.Canceled;
                Pointer(t.fingerId,t.position,t.phase==TouchPhase.Began,cancel||t.phase==TouchPhase.Ended,cancel);
            }
            if(Input.touchCount==0 && (Input.GetMouseButton(0)||Input.GetMouseButtonUp(0)))
                Pointer(Mouse,Input.mousePosition,Input.GetMouseButtonDown(0),Input.GetMouseButtonUp(0));
            if(page!=previous) return;
            if(Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P))
            {
                Switch(page==Page.Pause ? Page.Playing : page==Page.Playing ? Page.Pause : Page.Home); return;
            }
            if(page==Page.Home && Input.GetKeyDown(KeyCode.Return)) Load(save.HighestUnlocked);
            if(page!=Page.Playing) return;
            if(Input.GetKeyDown(KeyCode.R)) { Load(run.Stage.id-1); return; }
            if(Input.GetKeyDown(KeyCode.L) && !drag.Active) focusLamp=!focusLamp;
            if(Input.GetKeyDown(KeyCode.E)) Press(new Button{key=Key.Cat},Mouse);
            if(Input.GetKeyDown(KeyCode.H)) Press(new Button{key=Key.Hint},Mouse);
            if(Input.GetKeyDown(KeyCode.Space)||Input.GetKeyDown(KeyCode.UpArrow)) run.Jump();
            int move=(rightId>=0 || Input.GetKey(KeyCode.RightArrow)||Input.GetKey(KeyCode.D)?1:0)
                -(leftId>=0 || Input.GetKey(KeyCode.LeftArrow)||Input.GetKey(KeyCode.A)?1:0);
            if(move!=0) focusLamp=false;
            int old=run.Crossed, falls=run.Falls;
            bool met=run.HasCat;
            accumulator+=Mathf.Min(Time.deltaTime,.12f);
            while(accumulator>=Frame) { run.Step(Frame,move); accumulator-=Frame; }
            if(!met && run.HasCat)
            {
                PlayerPrefs.SetInt("loop.cat",1); PlayerPrefs.Save();
                Note(T("Пуши может удержать движущийся мост","Pushi can hold a moving bridge"));
            }
            else if(falls!=run.Falls) { ReleaseControls(); focusLamp=false; Note(T("Возвращение","Try again")); }
            else if(run.Crossed!=old) Note(T("Точка сохранения","Checkpoint"));
            Render(falls!=run.Falls);
            if(run.Won)
            {
                SetStars(run.Stage.id,run.Stars);
                save.CompleteLevel(run.Stage.id-1); Switch(Page.Result);
            }
        }
        void Render(bool snap)
        {
            float target=field.Center(focusLamp?run.LightX:run.X,run.Stage.world.width);
            if(snap) offset=target;
            else if(drag.Active)
            {
                offset=drag.Scroll(run,offset,width,Time.deltaTime);
                if(run.Crossed<run.Bridges.Length) Sound("updateLampFeedback",run.Bridges[run.Crossed].Coverage);
            }
            else offset=Mathf.Lerp(offset,target,1-Mathf.Exp(-10*Time.deltaTime));
            view.transform.position=new Vector3((offset+width/2)*.01f,-3,-10);
            world.Draw(run,offset,width,drag.Active);
        }

        void PauseIfNeeded() { if(page==Page.Playing) Switch(Page.Pause); }
        void OnApplicationFocus(bool value) { if(!value) PauseIfNeeded(); }
        void OnApplicationPause(bool value) { if(value) PauseIfNeeded(); }
        void OnDestroy() { world?.Release(); }

        void Paint(Rect r,Color color,float radius=12)
        {
            if(!drawing) return;
            GUI.DrawTexture(r,Texture2D.whiteTexture,ScaleMode.StretchToFill,true,0,color,0,radius);
        }
        void Label(Rect box,string text,int size,Color color)
        {
            if(!drawing) return;
            style.fontSize=size;
            style.normal.textColor=color;
            GUI.Label(box,text,style);
        }
        void Btn(Key key,Rect r,string label,bool strong=false,int index=0)
        {
            if(!drawing) { if(key!=Key.None) buttons[buttonCount++]=new Button { key=key,box=r,index=index }; return; }
            Paint(r,strong?Ice:FadeBorder);
            Paint(new Rect(r.x+1.4f,r.y+1.4f,r.width-2.8f,r.height-2.8f),strong?Ice:Ink);
            Label(r,label,r.height>=72?23:18,strong?Ink:Color.white);
        }
        static readonly Color FadeBorder=new Color(.53f,.78f,.96f,.75f);
        void OnGUI()
        {
            if(Event.current.type!=EventType.Repaint || scale<=0) return;
            if(style==null) style=new GUIStyle(GUI.skin.label) { alignment=TextAnchor.MiddleCenter, font=font, wordWrap=true };
            Matrix4x4 old=GUI.matrix;
            GUI.matrix=Matrix4x4.TRS(field.Rotated ? new Vector3(Screen.width,0,0) : Vector3.zero,
                Quaternion.Euler(0,0,field.Rotated?90:0),new Vector3(scale,scale,1));
            drawing=true;
            Layout();
            drawing=false; GUI.matrix=old;
        }
        void Layout()
        {
            float m=width*.5f;
            if(page==Page.Home || page==Page.Levels)
            {
                float w=Mathf.Max(width,600f*title.width/title.height);
                float h=w*title.height/title.width;
                if(drawing) GUI.DrawTexture(new Rect((width-w)*.58f,(600-h)*.5f,w,h),title);
                if(page==Page.Home)
                {
                    float x=Mathf.Max(safe,width*.242f-150);
                    Label(new Rect(x-22,83,344,124),"L O O P",78,Color.white);
                    Label(new Rect(x,193,300,42),T("ПОСЛЕДНИЙ ЦИКЛ","THE LAST CYCLE"),22,Ice);
                    Btn(Key.Play,new Rect(x,282,300,72),save.HighestUnlocked==0?T("Играть","Play"):T("Продолжить","Continue"),true);
                    Btn(Key.Levels,new Rect(x,370,300,66),T("Выбор уровня","Select level"));
                    Btn(Key.Language,new Rect(safe,14,70,50),english?"EN":"RU");
                    Btn(Key.Sound,new Rect(safe+82,14,124,50),muted?T("Без звука","Muted"):T("Звук","Sound"));
                    int total=0; for(int n=1;n<=20;n++) total+=Stars(n);
                    Label(new Rect(x,475,300,44),T("Звёзды","Stars")+"    "+total+"  /  60",21,Gold);
                }
                else
                {
                    Paint(new Rect(0,0,width,600),Ink,0);
                    Btn(Key.Home,new Rect(safe,18,132,54),T("В меню","Menu"));
                    Label(new Rect(m-175,18,350,54),T("Выбор уровня","Select level"),33,Ice);
                    float dx=Mathf.Min((width-2*safe)/5,196);
                    for(int i=0;i<20;i++)
                    {
                        bool open=save.IsUnlocked(i); Stage stage=campaign.levels[i];
                        string name=(english?stage.en:stage.ru).title;
                        string caption=(i+1).ToString("00")+(open?"   "+Stars(i+1)+"/3":"")+Environment.NewLine+name;
                        Btn(open?Key.Stage:Key.None,new Rect(m-2.5f*dx+i%5*dx+5,95+i/5*112,dx-10,98),caption,open&&i==save.HighestUnlocked,i);
                    }
                }
                return;
            }
            if(page==Page.Playing)
            {
                Btn(Key.Hint,new Rect(safe,14,136,54),T("Подсказка","Hint"));
                bool offLeft=run.LightX-offset < 28, offRight=run.LightX-offset > width-28;
                string lampLabel=(offLeft?"‹  ":"")+T("Свет","Light")+(offRight?"  ›":"");
                Btn(Key.Focus,new Rect(safe+146,14,110,54),focusLamp?T("Арзон","Arzon"):lampLabel,
                    !focusLamp && (offLeft || offRight) && run.Crossed<run.Bridges.Length);
                Btn(Key.Pause,new Rect(width-safe-104,14,104,54),T("Пауза","Pause"));
                var stage=run.Stage;
                string heading=stage.id.ToString("00")+"    "+(english?stage.en:stage.ru).title+"    "+run.Crossed+"/"+run.Bridges.Length;
                Label(new Rect(safe+270,14,width-2*safe-386,54),heading,19,Color.white);
                float y=600-bottom-86;
                Btn(Key.Left,new Rect(safe,y,84,84),"‹");
                Btn(Key.Right,new Rect(safe+96,y,84,84),"›");
                Btn(Key.Jump,new Rect(width-safe-116,y,116,84),T("Прыжок","Jump"));
                if(run.HasCat)
                {
                    float cooldown=run.AnchorReady-run.Time;
                    string label=cooldown>0 ? Mathf.CeilToInt(cooldown)+T(" с"," s") : T("Пуши","Pushi");
                    Btn(Key.Cat,new Rect(width-safe-224,y,98,84),label,cooldown<=0);
                }
                string msg=null;
                if(run.Phase==3 && !run.Switches[1].Done)
                    msg=run.Switches[1].Gate.Open ? T("Прыгни над золотыми стрелками","Jump over the gold arrows")
                        : T("Удержи тень на втором сенсоре","Hold the shadow on the second sensor");
                else if(run.Time<noticeUntil) msg=notice;
                else if(stage.id==1 && run.Crossed==0)
                    msg=run.Bridges[0].Solid?T("Мост готов. Иди вправо","Bridge ready. Move right"):T("Перетащи золотой шар влево","Drag the golden orb left");
                else if(run.Time<4) msg=(english?stage.en:stage.ru).description;
                if(msg!=null)
                {
                    Rect box=new Rect(safe+193,y,width-2*safe-432,78);
                    Paint(box,Ink); Label(box,msg,19,Gold);
                }
                return;
            }
            Paint(new Rect(0,0,width,600),new Color(.015f,.024f,.11f,.68f),0);
            Paint(new Rect(m-242,44,484,512),Ink,24);
            Rect Heading=new Rect(m-226,70,452,65);
            if(page==Page.Pause)
            {
                Label(Heading,T("Пауза","Paused"),38,Ice);
                Btn(Key.Resume,new Rect(m-171,155,342,64),T("Продолжить","Resume"),true);
                Btn(Key.Repeat,new Rect(m-171,232,342,64),T("Заново","Restart"));
                Btn(Key.Sound,new Rect(m-171,309,342,64),muted?T("Включить звук","Enable sound"):T("Выключить звук","Mute"));
                Btn(Key.Home,new Rect(m-171,386,342,64),T("В меню","Home"));
                Label(new Rect(m-232,468,464,60),"A / D    ·    Space    ·    E    ·    H    ·    L",18,Ice);
            }
            else
            {
                bool final=run.Stage.id==20;
                Label(Heading,final?T("Цикл завершён","Cycle complete"):T("Уровень пройден","Level clear"),36,Ice);
                Label(new Rect(m-215,142,430,70),T("Звёзды","Stars")+"    "+run.Stars+" / 3      "+run.Time.ToString("F1")+T(" с"," s"),26,Gold);
                Label(new Rect(m-202,201,404,103),final?T("Рассвет наступил. Арзон и Пуши вместе вышли за пределы Цикла.","Dawn broke. Arzon and Pushi walked beyond the Cycle together."):(english?run.Stage.en:run.Stage.ru).lore,20,Color.white);
                Btn(Key.Next,new Rect(m-170,321,340,65),final?T("В меню","Home"):T("Следующий уровень","Next level"),true);
                Btn(Key.Repeat,new Rect(m-170,400,165,60),T("Заново","Replay"));
                Btn(Key.Levels,new Rect(m+5,400,165,60),T("Уровни","Levels"));
            }
        }
    }
}
