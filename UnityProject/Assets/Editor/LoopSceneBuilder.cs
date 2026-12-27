#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using Loop.UnityGame;

namespace Loop.UnityGame.EditorTools
{
    /// <summary>
    /// Generates a functional Level 1 graybox scene so the Unity slice can be assembled
    /// consistently in Editor. Replace primitive meshes/materials with final art later.
    /// </summary>
    public static class LoopSceneBuilder
    {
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

            var floorMat = Material("LOOP_Floor_Night", new Color(0.08f, 0.10f, 0.18f), 0.35f);
            var trimMat = Material("LOOP_Cyan_Trim", new Color(0.12f, 0.72f, 0.92f), 0.7f);
            var crystalMat = Material("LOOP_Crystal", new Color(0.22f, 0.85f, 1f), 0.85f);
            var heroMat = Material("LOOP_Arzon_Blue", new Color(0.05f, 0.42f, 0.95f), 0.65f);
            var lampMat = Material("LOOP_Lamp_Gold", new Color(1f, 0.72f, 0.22f), 0.65f);
            var portalMat = Material("LOOP_Portal_Purple", new Color(0.65f, 0.24f, 1f), 0.8f);

            var left = Cube("Start Platform", new Vector3(-4.5f, -0.5f, 0f), new Vector3(7f, 1f, 2f), floorMat);
            var right = Cube("Exit Platform", new Vector3(7f, -0.5f, 0f), new Vector3(9f, 1f, 2f), floorMat);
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
            rb.drag = 0f;
            rb.angularDrag = 0.05f;
            rb.constraints = RigidbodyConstraints.FreezeRotation | RigidbodyConstraints.FreezePositionZ;
            var groundCheck = new GameObject("GroundCheck").transform;
            groundCheck.SetParent(player.transform, false);
            groundCheck.localPosition = new Vector3(0f, -0.92f, 0f);
            var controller = player.AddComponent<ArzonController>();
            SetObject(controller, "groundCheck", groundCheck);
            SetLayerMask(controller, "groundMask", ~0);

            var crystal = Cube("Shadow Crystal — Bridge 1", new Vector3(-1.5f, 2.25f, 0f), new Vector3(1.05f, 0.72f, 0.85f), crystalMat);
            crystal.GetComponent<BoxCollider>().isTrigger = false;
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
            var lampDrag = lamp.AddComponent<LampDragController>();\n            SetObject(lampDrag, "lamp", lamp.transform);\n            SetVector2(lampDrag, "minBounds", new Vector2(-7f, 2f));\n            SetVector2(lampDrag, "maxBounds", new Vector2(0f, 5.5f));\n            SetFloat(lampDrag, "dragPlaneZ", -0.3f);

            var bridgeVisual = Cube("Shadow Bridge Visual (starts hidden)", new Vector3(0.75f, 0.06f, 0f), new Vector3(3.5f, 0.12f, 1.8f), trimMat);
            bridgeVisual.SetActive(false);
            var groundReference = new GameObject("Ground Surface Reference").transform;\n            groundReference.position = Vector3.zero;\n            var leftBank = new GameObject("Bridge Left Bank").transform;
            leftBank.position = new Vector3(-1f, 0f, 0f);
            var rightBank = new GameObject("Bridge Right Bank").transform;
            rightBank.position = new Vector3(2.5f, 0f, 0f);

            var solverObject = new GameObject("Shadow Bridge Solver");
            var solver = solverObject.AddComponent<ShadowBridgeSolver>();
            SetObject(solver, "lightSource", lamp.transform);
            SetObject(solver, "groundPlane", groundReference);
            var solverSerialized = new SerializedObject(solver);
            var bridgeArray = solverSerialized.FindProperty("bridges");
            bridgeArray.arraySize = 1;
            var bridge = bridgeArray.GetArrayElementAtIndex(0);
            bridge.FindPropertyRelative("id").stringValue = "bridge-1";
            bridge.FindPropertyRelative("leftBank").objectReferenceValue = leftBank;
            bridge.FindPropertyRelative("rightBank").objectReferenceValue = rightBank;
            bridge.FindPropertyRelative("bridgeVisual").objectReferenceValue = bridgeVisual;
            bridge.FindPropertyRelative("active").boolValue = false;
            solverSerialized.ApplyModifiedPropertiesWithoutUndo();

            var portal = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            portal.name = "Level Exit Portal";
            portal.transform.position = new Vector3(10f, 1.15f, 0f);
            portal.transform.localScale = new Vector3(0.9f, 1.15f, 0.18f);
            portal.GetComponent<Renderer>().sharedMaterial = portalMat;
            var flowObject = new GameObject("Level Flow");
            var flow = flowObject.AddComponent<LevelFlowController>();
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
            cameraObject.transform.rotation = Quaternion.identity;
            var cameraFollow = cameraObject.AddComponent<SideViewCamera>();
            SetObject(cameraFollow, "target", player.transform);\n            SetObject(lampDrag, "gameplayCamera", camera);

            var audio = new GameObject("Audio Director").AddComponent<LoopAudioDirector>();
            AddAudioSource(audio.gameObject, "Music Source");
            AddAudioSource(audio.gameObject, "Ambience Source");
            AddAudioSource(audio.gameObject, "SFX Source");
            SetObject(audio, "musicSource", audio.transform.Find("Music Source").GetComponent<AudioSource>());
            SetObject(audio, "ambienceSource", audio.transform.Find("Ambience Source").GetComponent<AudioSource>());
            SetObject(audio, "sfxSource", audio.transform.Find("SFX Source").GetComponent<AudioSource>());

            portal.SetActive(false);\n            EditorSceneManager.MarkSceneDirty(scene);
            EditorSceneManager.SaveScene(scene, "Assets/Scenes/LOOP_Level01_Prototype.unity");
            Selection.activeGameObject = player;
            Debug.Log("LOOP Level 1 prototype scene generated. Primitive art is graybox only; run and tune in Unity Editor.");
        }

        static GameObject Cube(string name, Vector3 position, Vector3 scale, Material material)
        {
            var obj = GameObject.CreatePrimitive(PrimitiveType.Cube);
            obj.name = name;
            obj.transform.position = position;
            obj.transform.localScale = scale;
            obj.GetComponent<Renderer>().sharedMaterial = material;
            return obj;
        }

        static Material Material(string name, Color color, float smoothness)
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

        static void SetVector2(Object target, string property, Vector2 value)\n        {\n            var serialized = new SerializedObject(target);\n            serialized.FindProperty(property).vector2Value = value;\n            serialized.ApplyModifiedPropertiesWithoutUndo();\n        }\n\n        static void SetFloat(Object target, string property, float value)\n        {\n            var serialized = new SerializedObject(target);\n            serialized.FindProperty(property).floatValue = value;\n            serialized.ApplyModifiedPropertiesWithoutUndo();\n        }\n\n        static void SetLayerMask(Object target, string property, LayerMask value)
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
