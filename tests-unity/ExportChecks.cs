using System;
using System.IO;
using Loop.UnityGame.EditorTools;

static class ExportChecks
{
    // Isolated input fixtures for the export validator, never a playable player.
    public static void Test()
    {
        string directory = Directory.CreateTempSubdirectory("loop-check-").FullName;
        try
        {
            string Local(string name) => Path.Combine(directory,name);
            void MustReject()
            {
                try { WebFiles.Verify(directory); }
                catch (InvalidDataException) { return; }
                throw new Exception("incomplete export accepted");
            }

            Directory.CreateDirectory(Local("Build"));
            var template = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "template.html"));
            var index = template.Replace("{{{ LOADER_FILENAME }}}","LOOP.loader.js")
                .Replace("{{{ FRAMEWORK_FILENAME }}}","LOOP.framework.js")
                .Replace("{{{ DATA_FILENAME }}}","LOOP.data")
                .Replace("{{{ CODE_FILENAME }}}","LOOP.wasm");
            foreach (var name in new[] {"Build/LOOP.loader.js","Build/LOOP.data","Build/LOOP.framework.js","SoundFX.js","display.js"})
                File.WriteAllText(Local(name),"test fixture");
            byte[] header = {0,97,115,109,1,0,0,0};
            File.WriteAllText(Local("index.html"),index);
            File.WriteAllBytes(Local("Build/old.wasm"),header);
            MustReject();
            File.WriteAllText(Local("Build/LOOP.wasm"),"not a wasm file");
            MustReject();
            File.WriteAllBytes(Local("Build/LOOP.wasm"),header);
            WebFiles.Verify(directory);
            File.WriteAllText(Local("index.html"),template);
            MustReject();
            File.WriteAllText(Local("index.html"),index);
            File.WriteAllText(Local("display.js"),"");
            MustReject();
            Console.WriteLine("PASS web export validator fixtures");
        }
        finally { Directory.Delete(directory,true); }
    }
}
