using System.Collections;
using UnityEngine;

namespace Loop.UnityGame
{
    [RequireComponent(typeof(Collider))]
    public sealed class LoopHazard : MonoBehaviour
    {
        [SerializeField] LoopCheckpoint checkpoint;
        [SerializeField] string playerTag = "Player";
        [SerializeField] float respawnDelay = 0.25f;
        bool activeRespawn;

        void Awake() => GetComponent<Collider>().isTrigger = true;

        void OnTriggerEnter(Collider other)
        {
            if (activeRespawn || !other.CompareTag(playerTag) || !checkpoint) return;
            activeRespawn = true;
            StartCoroutine(Respawn(other.transform));
        }

        IEnumerator Respawn(Transform player)
        {
            var body = player.GetComponent<Rigidbody>();
            if (body)
            {
                body.velocity = Vector3.zero;
                body.isKinematic = true;
            }
            yield return new WaitForSecondsRealtime(Mathf.Max(0.05f, respawnDelay));
            // A fall below the configured kill plane delegates to the checkpoint's
            // single respawn routine, avoiding duplicate saved-position logic.
            player.position = new Vector3(player.position.x, -100f, player.position.z);
            if (body) body.isKinematic = false;
            activeRespawn = false;
        }
    }
}