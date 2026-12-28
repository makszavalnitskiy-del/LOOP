using System.IO;
using System.Text.RegularExpressions;

namespace Loop.UnityGame.EditorTools
{
    // Test the actual template references. An older .wasm left in the folder
    // must not make a broken export look successful.
    internal static class WebFiles
    {
        public static void Verify(string root)
        {
            foreach (var file in new[] {"index.html","display.js","SoundFX.js"}) RequireFile(root,file);
            string html = File.ReadAllText(Path.Combine(root,"index.html"));
            if (html.Contains("{{{") || !html.Contains("createUnityInstance"))
                throw new InvalidDataException("Incomplete Unity Web template");
            foreach (var ext in new[] {"loader.js","framework.js","data","wasm"})
            {
                var match = Regex.Match(html, "Build/[^/\"'<>:]+[.]" + Regex.Escape(ext) + "(?=[\"'])");
                if (!match.Success || match.Value.Contains("\\"))
                    throw new InvalidDataException("Missing Unity reference: " + ext);
                var file = RequireFile(root,match.Value);
                if (ext != "wasm") continue;
                using (var stream = file.OpenRead())
                using (var reader = new BinaryReader(stream))
                    if (stream.Length < 8 || reader.ReadUInt32() != 0x6d736100 || reader.ReadUInt32() != 1)
                        throw new InvalidDataException("Invalid WebAssembly header");
            }
        }

        static FileInfo RequireFile(string root,string relative)
        {
            var file = new FileInfo(Path.Combine(root,relative));
            if (!file.Exists || file.Length == 0) throw new InvalidDataException("Missing or empty " + relative);
            return file;
        }
    }
}
