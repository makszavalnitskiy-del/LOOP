using UnityEngine;
using UnityEngine.Events;

namespace Loop.UnityGame
{
    public sealed class PushiRelay : MonoBehaviour
    {
        [SerializeField] Transform followTarget;
        [SerializeField] float followDistance = 1.25f;
        [SerializeField] float followSmooth = 7f;
        [SerializeField] float relayRange = 1.1f;
        [SerializeField] ShadowSensor[] relaySensors;
        [SerializeField] UnityEvent onRelayCommand;
        ShadowSensor targetSensor;

        void LateUpdate()
        {
            if (!followTarget) return;
            var desired = followTarget.position + new Vector3(-followDistance, 0.65f, 0f);
            transform.position = Vector3.Lerp(transform.position, desired, Time.deltaTime * followSmooth);
        }

        public void CommandRelay()
        {
            if (targetSensor)
            {
                targetSensor = null;
                onRelayCommand?.Invoke();
                return;
            }
            var nearest = float.MaxValue;
            foreach (var sensor in relaySensors)
            {
                if (!sensor) continue;
                var distance = Vector3.Distance(transform.position, sensor.transform.position);
                if (distance < nearest && distance <= relayRange)
                {
                    nearest = distance;
                    targetSensor = sensor;
                }
            }
            if (targetSensor) onRelayCommand?.Invoke();
        }

        void Update()
        {
            if (!targetSensor) return;
            var distance = Vector3.Distance(transform.position, targetSensor.transform.position);
            targetSensor.SetShadowContact(distance <= relayRange, Time.deltaTime);
            if (targetSensor.Progress >= 1f) targetSensor = null;
        }
    }
}
