#if UNITY_EDITOR
using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;
using Loop.Campaign;

namespace Loop.UnityGame.EditorTools
{
    public static class LoopWebBuild
    {
        const string Scene = "Assets/Scenes/Loop.unity";

        // Unity Build Automation invokes this before it exports the player.
        // It owns the output directory and must perform exactly one build.
        public static void PreExport()
        {
            if (!AssetDatabase.LoadAssetAtPath<SceneAsset>(Scene))
                throw new InvalidDataException("Missing campaign scene");
            var data = JsonUtility.FromJson<CampaignData>(Require<TextAsset>("Campaign").text);
            if (data?.levels?.Length != 20) throw new InvalidDataException("Expected 20 stages");
            for (int i = 0; i < data.levels.Length; i++)
            {
                var stage = data.levels[i];
                if (stage.id != i + 1 || stage.gaps.Length == 0)
                    throw new InvalidDataException("Invalid stage " + (i + 1));
                new Run(stage);
            }
            Require<Font>("Nunito");
            foreach (var name in new[] {"title","valley","stone","arzon","pushi"}) Require<Texture2D>(name);
            foreach (var name in new[] {"Light","Resonance"})
                if (ShaderUtil.ShaderHasError(Require<Shader>(name)))
                    throw new InvalidDataException("Shader errors in " + name);

            EditorBuildSettings.scenes = new[] {new EditorBuildSettingsScene(Scene, true)};
            PlayerSettings.productName = "LOOP";
            PlayerSettings.companyName = "LOOP";
            PlayerSettings.defaultWebScreenWidth = 1920;
            PlayerSettings.defaultWebScreenHeight = 1080;
            PlayerSettings.WebGL.template = "PROJECT:Loop";
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            Debug.Log("LOOP: campaign, art, font and shaders found. Web template configured.");
        }

        static T Require<T>(string name) where T : UnityEngine.Object
        {
            T asset = Resources.Load<T>("Loop/" + name);
            if (!asset) throw new InvalidDataException("Missing resource Loop/" + name);
            return asset;
        }

        [MenuItem("LOOP/Build Web 1080p")]
        public static void Build()
        {
            try
            {
                PreExport();
                string output = Path.GetFullPath(Path.Combine(Application.dataPath,"../../build/WebGL"));
                var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                    scenes = new[] {Scene}, target = BuildTarget.WebGL,
                    locationPathName = output, options = BuildOptions.None
                });
                if (report.summary.result != BuildResult.Succeeded)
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

    // Runs for both cloud exports and builds made directly from the Unity Editor.
    public sealed class LoopWebOutput : IPostprocessBuildWithReport
    {
        public int callbackOrder => 100;
        public void OnPostprocessBuild(BuildReport report)
        {
            if (report.summary.platform != BuildTarget.WebGL) return;
            string root = report.summary.outputPath;
            if (File.Exists(root)) root = Path.GetDirectoryName(root);
            try { WebFiles.Verify(root); }
            catch (Exception error) { throw new BuildFailedException(error.Message); }
            Debug.Log("LOOP: Unity Web player files verified.");
        }
    }
}
#endif
