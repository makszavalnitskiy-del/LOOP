using UnityEngine;

namespace Loop.UnityGame
{
    [RequireComponent(typeof(Collider))]
    public sealed class LevelCompletionTrigger : MonoBehaviour
    {
        [SerializeField] LevelFlowController flow;
        [SerializeField] string playerTag = "Player";

        void Awake() { GetComponent<Collider>().isTrigger = true; }

        void OnTriggerEnter(Collider other)
        {
            if (other.CompareTag(playerTag) && flow) flow.CompleteLevel();
        }
    }
}
