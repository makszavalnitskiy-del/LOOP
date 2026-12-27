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
            StartCoroutine(Respawn());
        }

        System.Collections.IEnumerator Respawn()
        {
            var player = GameObject.FindGameObjectWithTag(playerTag);
            if (!player) { activeRespawn = false; yield break; }
            var body = player.GetComponent<Rigidbody>();
            if (body)
            {
                body.velocity = Vector3.zero;
                body.isKinematic = true;
            }
            yield return new WaitForSecondsRealtime(Mathf.Max(0.05f, respawnDelay));
            // The checkpoint component owns the saved transform; force a fall recovery
            // by placing the player below its fall limit, then it restores safely next frame.
            if (body) body.isKinematic = false;
            player.transform.position = new Vector3(player.transform.position.x, -100f, player.transform.position.z);
            activeRespawn = false;
        }
    }
}