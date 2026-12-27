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
    /// Deterministic gameplay approximation of a crystal shadow silhouette.
    /// Rendering shadows are visual feedback only; collision/bridge state never depends on pixels.
    /// </summary>
    public sealed class ShadowBridgeSolver : MonoBehaviour
    {
        [SerializeField] Transform lightSource;
        [SerializeField] Transform groundPlane;
        [SerializeField] BridgeTarget[] bridges;
        [SerializeField, Min(0.01f)] float minimumLightHeight = 0.1f;
        [SerializeField, Range(0.85f, 1f)] float activationCoverage = 0.995f;

        ShadowCrystal[] crystalCache;

        public Transform LightSource => lightSource;
        public BridgeTarget[] Bridges => bridges;

        void Awake() => RefreshCrystalCache();

        void RefreshCrystalCache()
        {
            crystalCache = FindObjectsByType<ShadowCrystal>(FindObjectsSortMode.None);
        }

        void Update()
        {
            if (!lightSource || !groundPlane || bridges == null) return;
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

        ShadowCrystal FindCrystalForBridge(string bridgeId)
        {
            if (crystalCache == null) RefreshCrystalCache();
            foreach (var crystal in crystalCache)
                if (crystal && crystal.BridgeId == bridgeId) return crystal;
            // Supports crystals spawned after solver Awake without scanning every frame.
            RefreshCrystalCache();
            foreach (var crystal in crystalCache)
                if (crystal && crystal.BridgeId == bridgeId) return crystal;
            return null;
        }

        float CalculateCoverage(ShadowCrystal crystal, BridgeTarget bridge)
        {
            var collider = crystal.GetComponent<Collider>();
            if (!collider) return 0f;
            var bounds = collider.bounds;
            if (lightSource.position.y <= bounds.max.y + minimumLightHeight) return 0f;

            // Project all four X/Y silhouette corners; diagonal min/max alone underestimates
            // the cast shadow whenever the light is offset vertically or horizontally.
            float groundY = groundPlane.position.y;
            float shadowMin = float.PositiveInfinity;
            float shadowMax = float.NegativeInfinity;
            Vector3 light = lightSource.position;
            for (int xi = 0; xi < 2; xi++)
            for (int yi = 0; yi < 2; yi++)
            {
                var point = new Vector3(xi == 0 ? bounds.min.x : bounds.max.x,
                    yi == 0 ? bounds.min.y : bounds.max.y, bounds.center.z);
                float denominator = light.y - point.y;
                if (Mathf.Abs(denominator) < 0.001f) continue;
                float t = (light.y - groundY) / denominator;
                float projectedX = light.x + (point.x - light.x) * t;
                shadowMin = Mathf.Min(shadowMin, projectedX);
                shadowMax = Mathf.Max(shadowMax, projectedX);
            }
            if (float.IsNaN(shadowMin) || float.IsInfinity(shadowMin) ||\n                float.IsNaN(shadowMax) || float.IsInfinity(shadowMax)) return 0f;

            float gapMin = Mathf.Min(bridge.leftBank.position.x, bridge.rightBank.position.x);
            float gapMax = Mathf.Max(bridge.leftBank.position.x, bridge.rightBank.position.x);
            float gapWidth = gapMax - gapMin;
            if (gapWidth <= 0.001f) return 0f;
            float overlap = Mathf.Max(0f, Mathf.Min(shadowMax, gapMax) - Mathf.Max(shadowMin, gapMin));
            return Mathf.Clamp01(overlap / gapWidth);
        }

        public bool IsBridgeActive(string id)
        {
            if (bridges == null) return false;
            foreach (var bridge in bridges)
                if (bridge != null && bridge.id == id) return bridge.active;
            return false;
        }
    }
}