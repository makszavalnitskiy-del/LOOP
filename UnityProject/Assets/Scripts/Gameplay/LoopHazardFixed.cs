using System.Collections;
using UnityEngine;

namespace Loop.UnityGame
{
    [RequireComponent(typeof(Collider))]
    public sealed class LoopHazardFixed : MonoBehaviour
    {
        [SerializeField] LoopCheckpointFixed checkpoint;
        [SerializeField] string playerTag = "Player";
        [SerializeField] float respawnDelay = 0.25f;
        bool activeRespawn;

        void Awake() => GetComponent<Collider>().isTrigger = true;

        void OnTriggerEnter(Collider other)
        {
            if (activeRespawn || !other.CompareTag(playerTag) || !checkpoint) return;
            activeRespawn = true;
            StartCoroutine(Respawn());
        }

        IEnumerator Respawn()
        {
            yield return new WaitForSecondsRealtime(Mathf.Max(0.05f, respawnDelay));
            checkpoint.RespawnNow();
            activeRespawn = false;
        }
    }
}