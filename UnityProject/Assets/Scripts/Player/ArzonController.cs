using UnityEngine;

namespace Loop.UnityGame
{
    [RequireComponent(typeof(Rigidbody), typeof(CapsuleCollider))]
    public sealed class ArzonController : MonoBehaviour
    {
        [SerializeField] float moveSpeed = 5.5f;
        [SerializeField] float jumpImpulse = 7.5f;
        [SerializeField] Transform groundCheck;
        [SerializeField] float groundCheckRadius = 0.18f;
        [SerializeField] LayerMask groundMask;
        [SerializeField] Animator animator;
        [SerializeField] Transform visualRoot;
        Rigidbody body;
        float moveInput;
        bool jumpQueued;
        bool grounded;

        void Awake()
        {
            body = GetComponent<Rigidbody>();
            body.constraints |= RigidbodyConstraints.FreezeRotation | RigidbodyConstraints.FreezePositionZ;
            if (!visualRoot) visualRoot = transform;
        }

        void Update()
        {
            // Touch controls override keyboard input while a mobile button is held.
            var touch = LoopTouchControls.Instance;
            moveInput = touch && Mathf.Abs(touch.Move) > 0.01f
                ? touch.Move : Input.GetAxisRaw("Horizontal");
            if (Input.GetButtonDown("Jump") || (touch && touch.ConsumeJump())) jumpQueued = true;
            grounded = groundCheck && Physics.CheckSphere(groundCheck.position, groundCheckRadius, groundMask);
            if (animator)
            {
                animator.SetFloat("Speed", Mathf.Abs(moveInput));
                animator.SetBool("Grounded", grounded);
            }
            if (Mathf.Abs(moveInput) > 0.01f)
            {
                var scale = visualRoot.localScale;
                scale.x = Mathf.Abs(scale.x) * Mathf.Sign(moveInput);
                visualRoot.localScale = scale;
            }
        }

        void FixedUpdate()
        {
            var velocity = body.velocity;
            velocity.x = moveInput * moveSpeed;
            body.velocity = velocity;
            if (jumpQueued && grounded)
            {
                body.AddForce(Vector3.up * jumpImpulse, ForceMode.Impulse);
                if (animator) animator.SetTrigger("Jump");
            }
            jumpQueued = false;
        }
    }
}