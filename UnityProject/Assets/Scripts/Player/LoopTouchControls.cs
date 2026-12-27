using UnityEngine;
using UnityEngine.EventSystems;

namespace Loop.UnityGame
{
    /// <summary>
    /// UI buttons can call PressLeft/PressRight/ReleaseMove/PressJump.
    /// Supports mobile touch without requiring a paid input package.
    /// </summary>
    public sealed class LoopTouchControls : MonoBehaviour
    {
        public static LoopTouchControls Instance { get; private set; }
        float move;
        bool jumpQueued;

        public float Move => move;
        public bool ConsumeJump()
        {
            bool value = jumpQueued;
            jumpQueued = false;
            return value;
        }

        void Awake()
        {
            if (Instance && Instance != this) { Destroy(gameObject); return; }
            Instance = this;
        }

        public void PressLeft() => move = -1f;
        public void PressRight() => move = 1f;
        public void ReleaseMove() => move = 0f;
        public void PressJump() => jumpQueued = true;
    }
}