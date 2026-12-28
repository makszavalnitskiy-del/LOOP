using UnityEngine;

namespace Loop.UnityGame
{
    public sealed class LampDragController : MonoBehaviour
    {
        [SerializeField] Camera gameplayCamera;
        [SerializeField] Transform lamp;
        [SerializeField] Vector2 minBounds = new Vector2(70f, 100f);
        [SerializeField] Vector2 maxBounds = new Vector2(360f, 330f);
        [SerializeField] float dragPlaneZ;
        bool dragging;

        void Update()
        {
            if (!gameplayCamera || !lamp) return;
            if (Input.GetMouseButtonDown(0)) dragging = HitLamp(Input.mousePosition);
            if (Input.GetMouseButtonUp(0)) dragging = false;
            if (!dragging || !Input.GetMouseButton(0)) return;

            var ray = gameplayCamera.ScreenPointToRay(Input.mousePosition);
            var plane = new Plane(Vector3.forward, new Vector3(0f, 0f, dragPlaneZ));
            if (!plane.Raycast(ray, out var distance)) return;
            var point = ray.GetPoint(distance);
            lamp.position = new Vector3(
                Mathf.Clamp(point.x, minBounds.x, maxBounds.x),
                Mathf.Clamp(point.y, minBounds.y, maxBounds.y),
                lamp.position.z);
        }

        bool HitLamp(Vector2 screenPosition)
        {
            var ray = gameplayCamera.ScreenPointToRay(screenPosition);
            return Physics.Raycast(ray, out var hit) && hit.transform == lamp;
        }
    }
}
