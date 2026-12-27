using UnityEngine;
using UnityEngine.SceneManagement;

namespace Loop.UnityGame
{
    public sealed class LoopCheckpoint : MonoBehaviour
    {
        [SerializeField] Transform player;
        [SerializeField] float fallLimitY = -8f;
        [SerializeField] float respawnDelay = 0.45f;
        Vector3 checkpointPosition;
        Quaternion checkpointRotation;
        bool respawning;

        void Start()
        {
            if (player)
            {
                checkpointPosition = player.position;
                checkpointRotation = player.rotation;
            }
        }

        void Update()
        {
            if (!player || respawning || player.position.y >= fallLimitY) return;
            StartCoroutine(Respawn());
        }

        public void RespawnNow()\n        {\n            if (!player || respawning) return;\n            StopAllCoroutines();\n            StartCoroutine(Respawn());\n        }\n\n        public void SetCheckpoint(Transform point)
        {
            if (!point) return;
            checkpointPosition = point.position;
            checkpointRotation = point.rotation;
        }

        System.Collections.IEnumerator Respawn()
        {
            respawning = true;
            var body = player.GetComponent<Rigidbody>();
            if (body)
            {
                body.velocity = Vector3.zero;
                body.isKinematic = true;
            }
            yield return new WaitForSecondsRealtime(respawnDelay);
            player.SetPositionAndRotation(checkpointPosition, checkpointRotation);
            if (body)
            {
                body.isKinematic = false;
                body.velocity = Vector3.zero;
            }
            respawning = false;
        }
    }
}