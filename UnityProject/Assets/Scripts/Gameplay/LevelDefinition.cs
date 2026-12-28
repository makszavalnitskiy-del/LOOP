using UnityEngine;

namespace Loop.UnityGame
{
    [CreateAssetMenu(menuName = "LOOP/Level Definition", fileName = "Level_01")]
    public sealed class LevelDefinition : ScriptableObject
    {
        [Min(1)] public int levelNumber = 1;
        public string chapterKey = "awakening";
        public string displayName = "Пробуждение";
        [TextArea] public string objective;
        public Vector3 playerSpawn;
        public Vector3 lampSpawn;
        public Vector2 lampMinBounds;
        public Vector2 lampMaxBounds;
        public GameObject levelPrefab;
        public string[] requiredBridgeIds;
        public string[] requiredSensorIds;

        void OnValidate()
        {
            levelNumber = Mathf.Clamp(levelNumber, 1, 20);
            lampMaxBounds.x = Mathf.Max(lampMaxBounds.x, lampMinBounds.x);
            lampMaxBounds.y = Mathf.Max(lampMaxBounds.y, lampMinBounds.y);
        }
    }
}
