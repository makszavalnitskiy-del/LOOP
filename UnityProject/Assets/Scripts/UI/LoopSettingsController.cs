using UnityEngine;
using UnityEngine.UI;

namespace Loop.UnityGame
{
    /// <summary>
    /// Optional UI bindings for sliders/toggles. Safe defaults, local save only.
    /// </summary>
    public sealed class LoopSettingsController : MonoBehaviour
    {
        [SerializeField] Slider musicSlider;
        [SerializeField] Slider ambienceSlider;
        [SerializeField] Slider sfxSlider;
        [SerializeField] Toggle screenShakeToggle;
        [SerializeField] Toggle reducedEffectsToggle;

        public bool ScreenShakeEnabled => PlayerPrefs.GetInt("loop.shake", 0) == 1;
        public bool ReducedEffects => PlayerPrefs.GetInt("loop.reducedfx", 0) == 1;

        void Start()
        {
            if (musicSlider) musicSlider.SetValueWithoutNotify(PlayerPrefs.GetFloat("loop.music", 0.42f));
            if (ambienceSlider) ambienceSlider.SetValueWithoutNotify(PlayerPrefs.GetFloat("loop.ambience", 0.28f));
            if (sfxSlider) sfxSlider.SetValueWithoutNotify(PlayerPrefs.GetFloat("loop.sfx", 0.75f));
            if (screenShakeToggle) screenShakeToggle.SetIsOnWithoutNotify(ScreenShakeEnabled);
            if (reducedEffectsToggle) reducedEffectsToggle.SetIsOnWithoutNotify(ReducedEffects);
        }

        public void SetMusic(float value) => ApplyMix(value, PlayerPrefs.GetFloat("loop.ambience", 0.28f), PlayerPrefs.GetFloat("loop.sfx", 0.75f));
        public void SetAmbience(float value) => ApplyMix(PlayerPrefs.GetFloat("loop.music", 0.42f), value, PlayerPrefs.GetFloat("loop.sfx", 0.75f));
        public void SetSfx(float value) => ApplyMix(PlayerPrefs.GetFloat("loop.music", 0.42f), PlayerPrefs.GetFloat("loop.ambience", 0.28f), value);

        void ApplyMix(float music, float ambience, float sfx)
        {
            if (LoopAudioDirector.Instance) LoopAudioDirector.Instance.SetMix(music, ambience, sfx);
            else
            {
                PlayerPrefs.SetFloat("loop.music", Mathf.Clamp01(music));
                PlayerPrefs.SetFloat("loop.ambience", Mathf.Clamp01(ambience));
                PlayerPrefs.SetFloat("loop.sfx", Mathf.Clamp01(sfx));
                PlayerPrefs.Save();
            }
        }

        public void SetScreenShake(bool enabled)
        {
            PlayerPrefs.SetInt("loop.shake", enabled ? 1 : 0);
            PlayerPrefs.Save();
        }

        public void SetReducedEffects(bool enabled)
        {
            PlayerPrefs.SetInt("loop.reducedfx", enabled ? 1 : 0);
            PlayerPrefs.Save();
        }
    }
}