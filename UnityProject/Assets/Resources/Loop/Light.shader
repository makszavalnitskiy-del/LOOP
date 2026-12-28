Shader "Loop/PaintedLight"
{
    Properties { _MainTex ("Texture", 2D) = "white" {} }
    SubShader {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Cull Off ZWrite Off ZTest Always
        Blend SrcAlpha OneMinusSrcAlpha
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex;
            struct V { float4 pos : POSITION; float2 uv : TEXCOORD0; fixed4 tint : COLOR; };
            struct O { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; fixed4 tint : COLOR; };
            O vert(V v) {
                O o;
                o.pos = UnityObjectToClipPos(v.pos);
                o.uv = v.uv;
                o.tint = v.tint;
                return o;
            }
            fixed4 frag(O i) : SV_Target { return tex2D(_MainTex, i.uv) * i.tint; }
            ENDCG
        }
    }
}
