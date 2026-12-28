using UnityEngine;
using UnityEngine.Events;

namespace Loop.UnityGame
{
    public sealed class ShadowSensor : MonoBehaviour
    {
        [SerializeField] string sensorId;
        [SerializeField] float chargeSeconds = 1.2f;
        [SerializeField] GameObject gate;
        [SerializeField] UnityEvent onCharged;
        float charge;
        bool completed;

        public string SensorId => sensorId;
        public float Progress => chargeSeconds <= 0f ? 1f : Mathf.Clamp01(charge / chargeSeconds);

        public void SetShadowContact(bool touching, float deltaTime)
        {
            if (completed) return;
            charge = touching ? Mathf.Min(chargeSeconds, charge + deltaTime) : Mathf.Max(0f, charge - deltaTime * 1.8f);
            if (charge < chargeSeconds) return;
            completed = true;
            if (gate) gate.SetActive(false);
            onCharged?.Invoke();
        }

        public void ResetSensor()
        {
            completed = false;
            charge = 0f;
            if (gate) gate.SetActive(true);
        }
    }

    public sealed class LevelFlowController : MonoBehaviour
    {
        [SerializeField] ShadowBridgeSolver bridgeSolver;
        [SerializeField] ShadowSensor[] sensors;
        [SerializeField] GameObject completionPortal;
        [SerializeField] UnityEvent onLevelComplete;
        bool completed;

        void Update()
        {
            if (completed || !bridgeSolver || !completionPortal) return;
            foreach (var sensor in sensors)
                if (sensor && sensor.Progress < 1f) return;
            foreach (var bridge in bridgeSolver.Bridges)
                if (bridge != null && !bridge.active) return;
            completionPortal.SetActive(true);
        }

        public void CompleteLevel()
        {
            if (completed) return;
            completed = true;
            onLevelComplete?.Invoke();
        }
    }
}
