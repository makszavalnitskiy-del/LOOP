using UnityEngine;
using UnityEngine.Events;

namespace Loop.UnityGame
{
    [System.Serializable]
    public class BridgeTarget
    {
        public string id;
        public Transform leftBank;
        public Transform rightBank;
        public GameObject bridgeVisual;
        [Range(0f, 1f)] public float coverage;
        public UnityEvent onBridgeActivated;
        [HideInInspector] public bool active;
    }

    /// <summary>
    /// Projects a crystal silhouette onto the ground plane from a movable light.
    /// This first Unity slice uses a deterministic geometric model for reliable puzzle logic;
    /// URP shadow visuals can be layered on top without making collision state depend on pixels.
    /// </summary>
    public sealed class ShadowBridgeSolver : MonoBehaviour
    {
        [SerializeField] Transform lightSource;
        [SerializeField] Transform groundPlane;
        [SerializeField] BridgeTarget[] bridges;
        [SerializeField, Min(0.01f)] float minimumLightHeight = 0.1f;
        [SerializeField, Range(0.85f, 1f)] float activationCoverage = 0.995f;
        [SerializeField] LayerMask crystalMask = ~0;
        [SerializeField] float rayDistance = 100f;

        public Transform LightSource => lightSource;
        public BridgeTarget[] Bridges => bridges;

        void Update()
        {
            if (!lightSource || !groundPlane) return;
            foreach (var bridge in bridges)
            {
                if (bridge == null || !bridge.leftBank || !bridge.rightBank) continue;
                var crystal = FindCrystalForBridge(bridge.id);
                var coverage = crystal ? CalculateCoverage(crystal, bridge) : 0f;
                bridge.coverage = coverage;
                var solved = coverage >= activationCoverage;
                if (solved == bridge.active) continue;
                bridge.active = solved;
                if (bridge.bridgeVisual) bridge.bridgeVisual.SetActive(solved);
                bridge.onBridgeActivated?.Invoke();
            }
        }

        Collider FindCrystalForBridge(string bridgeId)
        {
            var crystals = FindObjectsByType<ShadowCrystal>(FindObjectsSortMode.None);
            foreach (var crystal in crystals)
                if (crystal.BridgeId == bridgeId) return crystal.GetComponent<Collider>();
            return null;
        }

        float CalculateCoverage(Collider crystal, BridgeTarget bridge)
        {
            if (lightSource.position.y <= crystal.bounds.max.y + minimumLightHeight) return 0f;
            // Side-view projection: extend the light-to-crystal ray down to the ground
            // and estimate the silhouette interval using the crystal's bounds.
            var bounds = crystal.bounds;
            var groundY = groundPlane.position.y;
            var projectedLeft = ProjectPoint(bounds.min, lightSource.position, groundY);
            var projectedRight = ProjectPoint(bounds.max, lightSource.position, groundY);
            var shadowMin = Mathf.Min(projectedLeft.x, projectedRight.x);
            var shadowMax = Mathf.Max(projectedLeft.x, projectedRight.x);
            var gapMin = bridge.leftBank.position.x;
            var gapMax = bridge.rightBank.position.x;
            var overlap = Mathf.Max(0f, Mathf.Min(shadowMax, gapMax) - Mathf.Max(shadowMin, gapMin));
            return Mathf.Clamp01(overlap / Mathf.Max(0.001f, gapMax - gapMin));
        }

        Vector3 ProjectPoint(Vector3 point, Vector3 light, float groundY)
        {
            var denominator = light.y - point.y;
            if (Mathf.Abs(denominator) < 0.001f) return new Vector3(point.x, groundY, point.z);
            var t = (light.y - groundY) / denominator;
            return new Vector3(light.x + (point.x - light.x) * t, groundY, point.z);
        }

        public bool IsBridgeActive(string id)
        {
            foreach (var bridge in bridges)
                if (bridge != null && bridge.id == id) return bridge.active;
            return false;
        }
    }
}
