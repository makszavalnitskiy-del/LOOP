using UnityEngine;

namespace Loop.UnityGame
{
    [RequireComponent(typeof(Collider))]
    public sealed class LoopCheckpointTrigger : MonoBehaviour
    {
        [SerializeField] LoopCheckpoint checkpoint;
        [SerializeField] Transform respawnPoint;
        [SerializeField] string playerTag = "Player";
        bool activated;

        void Awake() => GetComponent<Collider>().isTrigger = true;

        void OnTriggerEnter(Collider other)
        {
            if (activated || !other.CompareTag(playerTag) || !checkpoint || !respawnPoint) return;
            checkpoint.SetCheckpoint(respawnPoint);
            activated = true;
        }
    }
}