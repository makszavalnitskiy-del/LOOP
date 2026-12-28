#if UNITY_EDITOR
using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;
using Loop.Campaign;

namespace Loop.UnityGame.EditorTools
{
    public static class LoopWebBuild
    {
        [MenuItem("LOOP/Build Web 1080p")]
        public static void Build()
        {
            try
            {
                const string scene = "Assets/Scenes/Loop.unity";
                var data = JsonUtility.FromJson<CampaignData>(Resources.Load<TextAsset>("Loop/Campaign").text);
                if (data.levels.Length != 20) throw new InvalidDataException("Expected 20 stages");
                foreach (var level in data.levels) new Run(level);
                foreach (var name in new[] {"Loop/Light","Loop/Resonance"})
                {
                    var shader = Resources.Load<Shader>(name);
                    if (!shader || ShaderUtil.ShaderHasError(shader)) throw new InvalidDataException(name);
                }
                PlayerSettings.productName = "LOOP";
                PlayerSettings.companyName = "LOOP";
                PlayerSettings.defaultWebScreenWidth = 1920;
                PlayerSettings.defaultWebScreenHeight = 1080;
                PlayerSettings.WebGL.template = "PROJECT:Loop";
                PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
                string output = Path.GetFullPath(Path.Combine(Application.dataPath,"../../build/WebGL"));
                var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                    scenes = new[] {scene}, target = BuildTarget.WebGL,
                    locationPathName = output, options = BuildOptions.None
                });
                if (report.summary.result != BuildResult.Succeeded || !File.Exists(Path.Combine(output,"index.html")))
                    throw new Exception("Unity Web build failed");
                if (Application.isBatchMode) EditorApplication.Exit(0);
            }
            catch(Exception e)
            {
                Debug.LogException(e);
                if (Application.isBatchMode) EditorApplication.Exit(1);
                throw;
            }
        }
    }
}
#endif
