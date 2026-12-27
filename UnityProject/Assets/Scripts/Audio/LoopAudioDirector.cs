using System.Collections;
using UnityEngine;
using UnityEngine.Audio;

namespace Loop.UnityGame
{
    /// <summary>
    /// Free/local audio routing: looped chapter music, ambience, and one-shot gameplay cues.
    /// Audio clips are assigned in Inspector; no external service or paid asset dependency.
    /// </summary>
    public sealed class LoopAudioDirector : MonoBehaviour
    {
        public static LoopAudioDirector Instance { get; private set; }

        [Header("Sources")]
        [SerializeField] AudioSource musicSource;
        [SerializeField] AudioSource ambienceSource;
        [SerializeField] AudioSource sfxSource;
        [Header("Mix")]
        [SerializeField, Range(0f, 1f)] float musicVolume = 0.42f;
        [SerializeField, Range(0f, 1f)] float ambienceVolume = 0.28f;
        [SerializeField, Range(0f, 1f)] float sfxVolume = 0.75f;
        [SerializeField] float crossfadeSeconds = 1.8f;

        Coroutine musicFade;
        Coroutine ambienceFade;

        void Awake()
        {
            if (Instance && Instance != this) { Destroy(gameObject); return; }
            Instance = this;
            DontDestroyOnLoad(gameObject);
            ApplySavedMix();
            Configure(musicSource, true, musicVolume);
            Configure(ambienceSource, true, ambienceVolume);
            Configure(sfxSource, false, sfxVolume);
        }

        static void Configure(AudioSource source, bool loop, float volume)
        {
            if (!source) return;
            source.loop = loop;
            source.playOnAwake = false;
            source.volume = volume;
        }

        public void PlayChapter(AudioClip clip)
        {
            if (!musicSource || !clip || musicSource.clip == clip && musicSource.isPlaying) return;
            if (musicFade != null) StopCoroutine(musicFade);
            musicFade = StartCoroutine(Crossfade(musicSource, clip, musicVolume));
        }

        public void PlayAmbience(AudioClip clip)
        {
            if (!ambienceSource) return;
            if (ambienceFade != null) StopCoroutine(ambienceFade);
            ambienceFade = StartCoroutine(Crossfade(ambienceSource, clip, ambienceVolume));
        }

        IEnumerator Crossfade(AudioSource source, AudioClip next, float targetVolume)
        {
            float start = source.volume;
            float duration = Mathf.Max(0.05f, crossfadeSeconds * 0.5f);
            for (float t = 0f; t < duration; t += Time.unscaledDeltaTime)
            {
                source.volume = Mathf.Lerp(start, 0f, t / duration);
                yield return null;
            }
            source.volume = 0f;
            source.Stop();
            source.clip = next;
            if (next) source.Play();
            if (!next) yield break;
            for (float t = 0f; t < duration; t += Time.unscaledDeltaTime)
            {
                source.volume = Mathf.Lerp(0f, targetVolume, t / duration);
                yield return null;
            }
            source.volume = targetVolume;
        }

        public void PlayCue(AudioClip clip, float pitch = 1f)
        {
            if (!sfxSource || !clip) return;
            sfxSource.pitch = Mathf.Clamp(pitch, 0.85f, 1.15f);
            sfxSource.PlayOneShot(clip, sfxVolume);
        }

        public void PauseAll()\n        {\n            if (musicSource) musicSource.Pause();\n            if (ambienceSource) ambienceSource.Pause();\n        }\n\n        public void ResumeAll()\n        {\n            if (musicSource) musicSource.UnPause();\n            if (ambienceSource) ambienceSource.UnPause();\n        }\n\n        public void SetMix(float music, float ambience, float sfx)
        {
            musicVolume = Mathf.Clamp01(music);
            ambienceVolume = Mathf.Clamp01(ambience);
            sfxVolume = Mathf.Clamp01(sfx);
            if (musicSource) musicSource.volume = musicVolume;
            if (ambienceSource) ambienceSource.volume = ambienceVolume;
            PlayerPrefs.SetFloat("loop.music", musicVolume);
            PlayerPrefs.SetFloat("loop.ambience", ambienceVolume);
            PlayerPrefs.SetFloat("loop.sfx", sfxVolume);
            PlayerPrefs.Save();
        }

        void ApplySavedMix()
        {
            musicVolume = PlayerPrefs.GetFloat("loop.music", musicVolume);
            ambienceVolume = PlayerPrefs.GetFloat("loop.ambience", ambienceVolume);
            sfxVolume = PlayerPrefs.GetFloat("loop.sfx", sfxVolume);
        }
    }
}