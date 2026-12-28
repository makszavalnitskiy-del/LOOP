using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace Loop.UnityGame
{
    public sealed class LoopSceneTransition : MonoBehaviour
    {
        [SerializeField] Image fadeImage;
        [SerializeField] float fadeSeconds = 0.35f;
        bool transitioning;

        public void LoadScene(string sceneName)
        {
            if (!transitioning && !string.IsNullOrWhiteSpace(sceneName))
                StartCoroutine(FadeAndLoad(sceneName));
        }

        public void LoadNextBuildScene()
        {
            int next = SceneManager.GetActiveScene().buildIndex + 1;
            if (next < SceneManager.sceneCountInBuildSettings)
                StartCoroutine(FadeAndLoad(next));
        }

        IEnumerator FadeAndLoad(string sceneName)
        {
            transitioning = true;
            yield return Fade(1f);
            Time.timeScale = 1f;
            SceneManager.LoadScene(sceneName);
        }

        IEnumerator FadeAndLoad(int buildIndex)
        {
            transitioning = true;
            yield return Fade(1f);
            Time.timeScale = 1f;
            SceneManager.LoadScene(buildIndex);
        }

        IEnumerator Fade(float target)
        {
            if (!fadeImage) yield break;
            fadeImage.gameObject.SetActive(true);
            float start = fadeImage.color.a;
            float duration = Mathf.Max(0.01f, fadeSeconds);
            for (float t = 0f; t < duration; t += Time.unscaledDeltaTime)
            {
                var color = fadeImage.color;
                color.a = Mathf.Lerp(start, target, t / duration);
                fadeImage.color = color;
                yield return null;
            }
            var finalColor = fadeImage.color;
            finalColor.a = target;
            fadeImage.color = finalColor;
        }
    }
}