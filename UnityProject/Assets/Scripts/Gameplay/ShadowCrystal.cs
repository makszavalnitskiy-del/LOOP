using UnityEngine;

namespace Loop.UnityGame
{
    [RequireComponent(typeof(Collider))]
    public sealed class ShadowCrystal : MonoBehaviour
    {
        [SerializeField] string bridgeId = "bridge-1";
        [SerializeField] Transform visualRoot;
        [SerializeField] Vector3 idleBobAxis = Vector3.up;
        [SerializeField] float idleBobAmplitude = 0.08f;
        [SerializeField] float idleBobFrequency = 1.4f;

        Vector3 initialLocalPosition;
        public string BridgeId => bridgeId;

        void Awake()
        {
            if (!visualRoot) visualRoot = transform;
            initialLocalPosition = visualRoot.localPosition;
        }

        void Update()
        {
            visualRoot.localPosition = initialLocalPosition +
                idleBobAxis.normalized * (Mathf.Sin(Time.time * idleBobFrequency) * idleBobAmplitude);
        }
    }
}
