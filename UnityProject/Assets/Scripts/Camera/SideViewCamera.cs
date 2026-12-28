using UnityEngine;

namespace Loop.UnityGame
{
    public sealed class SideViewCamera : MonoBehaviour
    {
        [SerializeField] Transform target;
        [SerializeField] Vector3 offset = new Vector3(0f, 2.2f, -10f);
        [SerializeField] float smooth = 5f;
        [SerializeField] float lookAhead = 1.2f;
        ArzonController player;

        void Awake() { if (target) player = target.GetComponent<ArzonController>(); }

        void LateUpdate()
        {
            if (!target) return;
            var ahead = player ? Input.GetAxisRaw("Horizontal") * lookAhead : 0f;
            var desired = target.position + offset + Vector3.right * ahead;
            transform.position = Vector3.Lerp(transform.position, desired, Time.deltaTime * smooth);
            transform.rotation = Quaternion.identity;
        }
    }
}
