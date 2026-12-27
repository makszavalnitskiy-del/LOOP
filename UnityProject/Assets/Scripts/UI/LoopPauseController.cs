using UnityEngine;
using UnityEngine.Events;
using UnityEngine.SceneManagement;

namespace Loop.UnityGame
{
    public sealed class LoopPauseController : MonoBehaviour
    {
        [SerializeField] GameObject pausePanel;
        [SerializeField] UnityEvent onPaused;
        [SerializeField] UnityEvent onResumed;
        bool paused;

        public bool IsPaused => paused;

        void Update()
        {
            if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P))
                TogglePause();
        }

        public void TogglePause() => SetPaused(!paused);

        public void SetPaused(bool value)
        {
            if (paused == value) return;
            paused = value;
            Time.timeScale = paused ? 0f : 1f;
            if (pausePanel) pausePanel.SetActive(paused);
            if (paused)\n            {\n                if (LoopAudioDirector.Instance) LoopAudioDirector.Instance.PauseAll();\n                onPaused?.Invoke();\n            }\n            else\n            {\n                if (LoopAudioDirector.Instance) LoopAudioDirector.Instance.ResumeAll();\n                onResumed?.Invoke();\n            }
        }

        public void RestartLevel()
        {
            Time.timeScale = 1f;
            SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex);
        }

        public void ReturnToMenu(string menuSceneName)
        {
            Time.timeScale = 1f;
            if (!string.IsNullOrWhiteSpace(menuSceneName))
                SceneManager.LoadScene(menuSceneName);
        }

        void OnDisable()
        {
            Time.timeScale = 1f;
        }
    }
}