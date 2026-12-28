using UnityEngine;
using UnityEngine.SceneManagement;

namespace Loop.UnityGame
{
    /// <summary>
    /// Guest/local progression. No account or network required.
    /// Scene names are configured in build order; saving stores the next unlocked index.
    /// </summary>
    public sealed class LevelProgressionSave : MonoBehaviour
    {
        public static LevelProgressionSave Instance { get; private set; }
        [SerializeField] string[] levelSceneNames = new string[20];
        const string UnlockedKey = "loop.progress.unlocked";
        const string CompletedKey = "loop.progress.completed";

        public int HighestUnlocked => Mathf.Clamp(PlayerPrefs.GetInt(UnlockedKey, 0), 0,
            Mathf.Max(0, levelSceneNames.Length - 1));
        public int CompletedCount => Mathf.Clamp(PlayerPrefs.GetInt(CompletedKey, 0), 0,
            levelSceneNames.Length);

        void Awake()
        {
            if (Instance && Instance != this) { Destroy(gameObject); return; }
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }

        public bool IsUnlocked(int levelIndex) =>
            levelIndex >= 0 && levelIndex < levelSceneNames.Length && levelIndex <= HighestUnlocked;

        public void CompleteLevel(int levelIndex)
        {
            if (levelIndex < 0 || levelIndex >= levelSceneNames.Length) return;
            int next = Mathf.Min(levelSceneNames.Length - 1, levelIndex + 1);
            if (next > PlayerPrefs.GetInt(UnlockedKey, 0))
                PlayerPrefs.SetInt(UnlockedKey, next);
            PlayerPrefs.SetInt(CompletedKey, Mathf.Max(CompletedCount, levelIndex + 1));
            PlayerPrefs.Save();
        }

        public bool LoadLevel(int levelIndex)
        {
            if (!IsUnlocked(levelIndex) || string.IsNullOrWhiteSpace(levelSceneNames[levelIndex]))
                return false;
            SceneManager.LoadScene(levelSceneNames[levelIndex]);
            return true;
        }

        public bool Continue()
        {
            int index = HighestUnlocked;
            if (index >= levelSceneNames.Length) index = levelSceneNames.Length - 1;
            return LoadLevel(index);
        }

        public void ResetProgress()
        {
            PlayerPrefs.DeleteKey(UnlockedKey);
            PlayerPrefs.DeleteKey(CompletedKey);
            PlayerPrefs.Save();
        }
    }
}