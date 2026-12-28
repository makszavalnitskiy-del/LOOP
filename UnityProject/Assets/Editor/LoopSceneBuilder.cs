#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using Loop.UnityGame;

namespace Loop.UnityGame.EditorTools
{
    /// <summary>Creates a playable primitive graybox for rapid Unity Editor iteration.</summary>
    public static class LoopSceneBuilder
    {
        const int GroundLayer = 8;

        [MenuItem("LOOP/Build Prototype Level 1")]
        public static void BuildLevelOne()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.13f, 0.12f, 0.22f);
            RenderSettings.fog = true;
            RenderSettings.fogColor = new Color(0.035f, 0.035f, 0.09f);
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogStartDistance = 18f;
            RenderSettings.fogEndDistance = 48f;

            var floorMat = MakeMaterial("LOOP_Floor_Night", new Color(0.08f, 0.10f, 0.18f), 0.35f);
            var trimMat = MakeMaterial("LOOP_Cyan_Trim", new Color(0.12f, 0.72f, 0.92f), 0.7f);
            var crystalMat = MakeMaterial("LOOP_Crystal", new Color(0.22f, 0.85f, 1f), 0.85f);
            var heroMat = MakeMaterial("LOOP_Arzon_Blue", new Color(0.05f, 0.42f, 0.95f), 0.65f);
            var lampMat = MakeMaterial("LOOP_Lamp_Gold", new Color(1f, 0.72f, 0.22f), 0.65f);
            var portalMat = MakeMaterial("LOOP_Portal_Purple", new Color(0.65f, 0.24f, 1f), 0.8f);

            var left = Cube("Start Platform", new Vector3(-4.5f, -0.5f, 0f), new Vector3(7f, 1f, 2f), floorMat, GroundLayer);
            Cube("Exit Platform", new Vector3(7f, -0.5f, 0f), new Vector3(9f, 1f, 2f), floorMat, GroundLayer);
            Cube("Start Edge Neon", new Vector3(-1.05f, 0.02f, -0.2f), new Vector3(0.08f, 0.08f, 2.2f), trimMat);
            Cube("Exit Edge Neon", new Vector3(2.55f, 0.02f, -0.2f), new Vector3(0.08f, 0.08f, 2.2f), trimMat);

            var player = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            player.name = "Arzon_Player";
            player.tag = "Player";
            player.transform.position = new Vector3(-5.3f, 1.15f, 0f);
            player.transform.localScale = new Vector3(0.75f, 1f, 0.75f);
            player.GetComponent<Renderer>().sharedMaterial = heroMat;
            var rb = player.AddComponent<Rigidbody>();
            rb.mass = 1f;
            rb.constraints = RigidbodyConstraints.FreezeRotation | RigidbodyConstraints.FreezePositionZ;
            var groundCheck = new GameObject("GroundCheck").transform;
            groundCheck.SetParent(player.transform, false);
            groundCheck.localPosition = new Vector3(0f, -0.98f, 0f);
            var controller = player.AddComponent<ArzonController>();
            SetObject(controller, "groundCheck", groundCheck);
            SetLayerMask(controller, "groundMask", 1 << GroundLayer);

            var crystal = Cube("Shadow Crystal — Bridge 1", new Vector3(-1.5f, 2.25f, 0f), new Vector3(1.05f, 0.72f, 0.85f), crystalMat);
            crystal.AddComponent<ShadowCrystal>();

            var lamp = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            lamp.name = "Drag Lamp";
            lamp.transform.position = new Vector3(-3.2f, 4.1f, -0.3f);
            lamp.transform.localScale = Vector3.one * 0.42f;
            lamp.GetComponent<Renderer>().sharedMaterial = lampMat;
            lamp.GetComponent<SphereCollider>().radius = 1.35f;
            var pointLight = lamp.AddComponent<Light>();
            pointLight.type = LightType.Point;
            pointLight.range = 10f;
            pointLight.intensity = 4f;
            pointLight.color = new Color(0.35f, 0.78f, 1f);
            var lampDrag = lamp.AddComponent<LampDragController>();
            SetObject(lampDrag, "lamp", lamp.transform);
            SetVector2(lampDrag, "minBounds", new Vector2(-7f, 2f));
            SetVector2(lampDrag, "maxBounds", new Vector2(0f, 5.5f));
            SetFloat(lampDrag, "dragPlaneZ", -0.3f);

            var bridgeVisual = Cube("Shadow Bridge Visual (starts hidden)", new Vector3(0.75f, 0.06f, 0f), new Vector3(3.5f, 0.12f, 1.8f), trimMat, GroundLayer);
            bridgeVisual.SetActive(false);
            var groundReference = new GameObject("Ground Surface Reference").transform;
            groundReference.position = Vector3.zero;
            var leftBank = new GameObject("Bridge Left Bank").transform;
            leftBank.position = new Vector3(-1f, 0f, 0f);
            var rightBank = new GameObject("Bridge Right Bank").transform;
            rightBank.position = new Vector3(2.5f, 0f, 0f);

            var solver = new GameObject("Shadow Bridge Solver").AddComponent<ShadowBridgeSolver>();
            SetObject(solver, "lightSource", lamp.transform);
            SetObject(solver, "groundPlane", groundReference);
            var so = new SerializedObject(solver);
            var array = so.FindProperty("bridges");
            array.arraySize = 1;
            var item = array.GetArrayElementAtIndex(0);
            item.FindPropertyRelative("id").stringValue = "bridge-1";
            item.FindPropertyRelative("leftBank").objectReferenceValue = leftBank;
            item.FindPropertyRelative("rightBank").objectReferenceValue = rightBank;
            item.FindPropertyRelative("bridgeVisual").objectReferenceValue = bridgeVisual;
            so.ApplyModifiedPropertiesWithoutUndo();

            var portal = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            portal.name = "Level Exit Portal";
            portal.transform.position = new Vector3(10f, 1.15f, 0f);
            portal.transform.localScale = new Vector3(0.9f, 1.15f, 0.18f);
            portal.GetComponent<Renderer>().sharedMaterial = portalMat;
            portal.SetActive(false);
            var flow = new GameObject("Level Flow").AddComponent<LevelFlowController>();
            SetObject(flow, "bridgeSolver", solver);
            SetArray(flow, "sensors", 0);
            SetObject(flow, "completionPortal", portal);
            var trigger = portal.AddComponent<LevelCompletionTrigger>();
            SetObject(trigger, "flow", flow);
            portal.GetComponent<Collider>().isTrigger = true;

            var cameraObject = new GameObject("Main Camera");
            cameraObject.tag = "MainCamera";
            var camera = cameraObject.AddComponent<Camera>();
            camera.orthographic = false;
            camera.fieldOfView = 36f;
            cameraObject.transform.position = new Vector3(1f, 3.5f, -18f);
            var cameraFollow = cameraObject.AddComponent<SideViewCamera>();
            SetObject(cameraFollow, "target", player.transform);
            SetObject(lampDrag, "gameplayCamera", camera);

            var audioObject = new GameObject("Audio Director");
            var audio = audioObject.AddComponent<LoopAudioDirector>();
            AddAudioSource(audioObject, "Music Source");
            AddAudioSource(audioObject, "Ambience Source");
            AddAudioSource(audioObject, "SFX Source");
            SetObject(audio, "musicSource", audioObject.transform.Find("Music Source").GetComponent<AudioSource>());
            SetObject(audio, "ambienceSource", audioObject.transform.Find("Ambience Source").GetComponent<AudioSource>());
            SetObject(audio, "sfxSource", audioObject.transform.Find("SFX Source").GetComponent<AudioSource>());

            EditorSceneManager.MarkSceneDirty(scene);
            EditorSceneManager.SaveScene(scene, "Assets/Scenes/LOOP_Level01_Prototype.unity");
            Selection.activeGameObject = player;
            Debug.Log("LOOP Level 1 graybox generated. Replace primitives with final models/materials and test in Editor.");
        }

        static GameObject Cube(string name, Vector3 position, Vector3 scale, Material material, int layer = 0)
        {
            var obj = GameObject.CreatePrimitive(PrimitiveType.Cube);
            obj.name = name;
            obj.transform.position = position;
            obj.transform.localScale = scale;
            obj.layer = layer;
            obj.GetComponent<Renderer>().sharedMaterial = material;
            return obj;
        }

        static Material MakeMaterial(string name, Color color, float smoothness)
        {
            var shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            var material = new Material(shader) { name = name, color = color };
            if (material.HasProperty("_Smoothness")) material.SetFloat("_Smoothness", smoothness);
            if (material.HasProperty("_EmissionColor"))
            {
                material.EnableKeyword("_EMISSION");
                material.SetColor("_EmissionColor", color * 0.35f);
            }
            return material;
        }

        static void SetObject(Object target, string property, Object value)
        {
            var serialized = new SerializedObject(target);
            serialized.FindProperty(property).objectReferenceValue = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        static void SetVector2(Object target, string property, Vector2 value)
        {
            var serialized = new SerializedObject(target);
            serialized.FindProperty(property).vector2Value = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        static void SetFloat(Object target, string property, float value)
        {
            var serialized = new SerializedObject(target);
            serialized.FindProperty(property).floatValue = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        static void SetLayerMask(Object target, string property, LayerMask value)
        {
            var serialized = new SerializedObject(target);
            serialized.FindProperty(property).intValue = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        static void SetArray(Object target, string property, int size)
        {
            var serialized = new SerializedObject(target);
            serialized.FindProperty(property).arraySize = size;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        static void AddAudioSource(GameObject parent, string childName)
        {
            var child = new GameObject(childName);
            child.transform.SetParent(parent.transform, false);
            child.AddComponent<AudioSource>();
        }
    }
}
#endif
