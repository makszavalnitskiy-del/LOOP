#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

namespace Loop.UnityGame.EditorTools
{
    /// <summary>
    /// Free, locally generated stylized 3D character blockout. Replace with authored meshes
    /// and rigged animation later; this avoids external/paid asset dependencies.
    /// </summary>
    public static class LoopCharacterArtBuilder
    {
        [MenuItem("LOOP/Create Stylized Arzon and Pushi Art")]
        public static void CreateCharacters()
        {
            var root = new GameObject("LOOP_CharacterArt_Preview");
            var blue = Make("Arzon_Cobalt", new Color(0.06f, 0.28f, 0.88f), 0.62f);
            var cyan = Make("Arzon_Cyan_Edge", new Color(0.08f, 0.78f, 1f), 0.8f);
            var dark = Make("Arzon_Deep_Blue", new Color(0.025f, 0.07f, 0.23f), 0.4f);
            var purple = Make("Arzon_Purple_Eyes", new Color(0.72f, 0.28f, 1f), 0.8f);
            var pink = Make("Pushi_Pink_Lilac", new Color(0.82f, 0.24f, 0.72f), 0.6f);
            var fur = Make("Pushi_Night_Fur", new Color(0.16f, 0.075f, 0.29f), 0.48f);
            var ring = Make("Pushi_Glow_Ring", new Color(0.25f, 0.85f, 1f), 0.9f);

            var arzon = new GameObject("ARZON — 3D Art Blockout");
            arzon.transform.SetParent(root.transform, false);
            Part(arzon.transform, PrimitiveType.Capsule, "Torso", new Vector3(0f, 0.98f, 0f), new Vector3(0.48f, 0.7f, 0.34f), blue);
            Part(arzon.transform, PrimitiveType.Sphere, "Head", new Vector3(0f, 1.78f, 0f), new Vector3(0.55f, 0.54f, 0.42f), blue);
            Part(arzon.transform, PrimitiveType.Capsule, "Left Leg", new Vector3(-0.17f, 0.34f, 0f), new Vector3(0.19f, 0.42f, 0.2f), dark);
            Part(arzon.transform, PrimitiveType.Capsule, "Right Leg", new Vector3(0.17f, 0.34f, 0f), new Vector3(0.19f, 0.42f, 0.2f), dark);
            Part(arzon.transform, PrimitiveType.Capsule, "Left Arm", new Vector3(-0.42f, 1.05f, 0f), new Vector3(0.16f, 0.48f, 0.17f), blue);
            Part(arzon.transform, PrimitiveType.Capsule, "Right Arm", new Vector3(0.42f, 1.05f, 0f), new Vector3(0.16f, 0.48f, 0.17f), blue);
            Part(arzon.transform, PrimitiveType.Sphere, "Left Eye", new Vector3(-0.12f, 1.82f, -0.205f), new Vector3(0.095f, 0.14f, 0.06f), purple);
            Part(arzon.transform, PrimitiveType.Sphere, "Right Eye", new Vector3(0.12f, 1.82f, -0.205f), new Vector3(0.095f, 0.14f, 0.06f), purple);
            ConePart(arzon.transform, "Cyan Flame Crest", new Vector3(0f, 2.12f, 0.02f), new Vector3(0.24f, 0.42f, 0.2f), cyan);
            ConePart(arzon.transform, "Left Flame Strand", new Vector3(-0.22f, 2.02f, 0.03f), new Vector3(0.13f, 0.3f, 0.12f), cyan);
            ConePart(arzon.transform, "Right Flame Strand", new Vector3(0.2f, 2.03f, 0.03f), new Vector3(0.13f, 0.28f, 0.12f), cyan);
            Part(arzon.transform, PrimitiveType.Sphere, "Chest Core", new Vector3(0f, 1.18f, -0.17f), new Vector3(0.13f, 0.17f, 0.08f), cyan);

            var pushi = new GameObject("PUSHI — Fox Cat Art Blockout");
            pushi.transform.SetParent(root.transform, false);
            pushi.transform.localPosition = new Vector3(2.2f, 0f, 0f);
            Part(pushi.transform, PrimitiveType.Sphere, "Cat Body", new Vector3(0f, 0.42f, 0f), new Vector3(0.68f, 0.4f, 0.38f), fur);
            Part(pushi.transform, PrimitiveType.Sphere, "Cat Head", new Vector3(0.32f, 0.75f, -0.02f), new Vector3(0.46f, 0.42f, 0.38f), fur);
            ConePart(pushi.transform, "Left Ear", new Vector3(0.1f, 1.08f, 0f), new Vector3(0.2f, 0.38f, 0.18f), fur);
            ConePart(pushi.transform, "Right Ear", new Vector3(0.52f, 1.08f, 0f), new Vector3(0.2f, 0.38f, 0.18f), fur);
            ConePart(pushi.transform, "Left Ear Inner", new Vector3(0.1f, 1.02f, -0.12f), new Vector3(0.1f, 0.22f, 0.08f), pink);
            ConePart(pushi.transform, "Right Ear Inner", new Vector3(0.52f, 1.02f, -0.12f), new Vector3(0.1f, 0.22f, 0.08f), pink);
            Part(pushi.transform, PrimitiveType.Sphere, "Left Purple Eye", new Vector3(0.2f, 0.78f, -0.2f), new Vector3(0.08f, 0.12f, 0.05f), purple);
            Part(pushi.transform, PrimitiveType.Sphere, "Right Purple Eye", new Vector3(0.44f, 0.78f, -0.2f), new Vector3(0.08f, 0.12f, 0.05f), purple);
            var tail = Part(pushi.transform, PrimitiveType.Capsule, "Curled Tail", new Vector3(-0.55f, 0.68f, 0f), new Vector3(0.2f, 0.52f, 0.2f), fur);
            tail.transform.localRotation = Quaternion.Euler(0f, 0f, -52f);
            Part(pushi.transform, PrimitiveType.Sphere, "Tail Glow", new Vector3(-0.74f, 0.95f, -0.05f), new Vector3(0.22f, 0.22f, 0.22f), ring);

            Selection.activeGameObject = root;
            Debug.Log("Stylized Arzon and Pushi blockout created. This is art direction/prototype geometry, not final rigged production art.");
        }

        static GameObject ConePart(Transform parent, string name, Vector3 position, Vector3 scale, Material material)
        {
            // Unity's built-in PrimitiveType has no Cone entry; build a small low-poly cone mesh.
            const int sides = 12;
            var vertices = new Vector3[sides + 2];
            var triangles = new int[sides * 6];
            vertices[0] = new Vector3(0f, 0.5f, 0f);\n            vertices[sides + 1] = new Vector3(0f, -0.5f, 0f);
            for (int i = 0; i < sides; i++)
            {
                float angle = i * Mathf.PI * 2f / sides;
                vertices[i + 1] = new Vector3(Mathf.Cos(angle) * 0.5f, -0.5f, Mathf.Sin(angle) * 0.5f);
            }

            int t = 0;
            for (int i = 0; i < sides; i++)
            {
                int current = i + 1;
                int next = ((i + 1) % sides) + 1;
                triangles[t++] = 0;
                triangles[t++] = current;
                triangles[t++] = next;
                triangles[t++] = current;
                triangles[t++] = sides + 1;
                triangles[t++] = next;
            }

            var mesh = new Mesh { name = name + "_Mesh" };
            mesh.vertices = vertices;
            mesh.triangles = triangles;
            mesh.RecalculateNormals();
            var part = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
            part.transform.SetParent(parent, false);
            part.transform.localPosition = position;
            part.transform.localScale = scale;
            part.GetComponent<MeshFilter>().sharedMesh = mesh;
            part.GetComponent<MeshRenderer>().sharedMaterial = material;
            return part;
        }

        static GameObject Part(Transform parent, PrimitiveType type, string name, Vector3 position, Vector3 scale, Material material)
        {
            var part = GameObject.CreatePrimitive(type);
            part.name = name;
            part.transform.SetParent(parent, false);
            part.transform.localPosition = position;
            part.transform.localScale = scale;
            var collider = part.GetComponent<Collider>();
            if (collider) Object.DestroyImmediate(collider);
            part.GetComponent<Renderer>().sharedMaterial = material;
            return part;
        }

        static Material Make(string name, Color color, float smoothness)
        {
            var shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            var material = new Material(shader) { name = name, color = color };
            if (material.HasProperty("_Smoothness")) material.SetFloat("_Smoothness", smoothness);
            if (material.HasProperty("_EmissionColor"))
            {
                material.EnableKeyword("_EMISSION");
                material.SetColor("_EmissionColor", color * 0.25f);
            }
            return material;
        }
    }
}
#endif
