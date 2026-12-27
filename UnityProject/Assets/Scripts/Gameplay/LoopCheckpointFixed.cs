using System.Collections;
using UnityEngine;

namespace Loop.UnityGame
{
    public sealed class LoopCheckpointFixed : MonoBehaviour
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
            if (player && !respawning && player.position.y < fallLimitY)
                RespawnNow();
        }

        public void RespawnNow()
        {
            if (!player || respawning) return;
            StartCoroutine(RespawnRoutine());
        }

        public void SetCheckpoint(Transform point)
        {
            if (!point) return;
            checkpointPosition = point.position;
            checkpointRotation = point.rotation;
        }

        IEnumerator RespawnRoutine()
        {
            respawning = true;
            var body = player.GetComponent<Rigidbody>();
            if (body)
            {
                body.velocity = Vector3.zero;
                body.isKinematic = true;
            }
            yield return new WaitForSecondsRealtime(Mathf.Max(0.05f, respawnDelay));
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