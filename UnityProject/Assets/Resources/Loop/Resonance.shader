Shader "Loop/Resonance"
{
    Properties { _Clock("Cycle time", Float) = 0 }
    SubShader {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" }
        Cull Off ZWrite Off ZTest Always
        Blend SrcAlpha One
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            float _Clock;
            struct V { float4 pos : POSITION; float2 uv : TEXCOORD0; float2 kind : TEXCOORD1; fixed4 tint : COLOR; };
            struct O { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; float kind : TEXCOORD1; fixed4 tint : COLOR; };
            O vert(V v) {
                O o;
                o.pos = UnityObjectToClipPos(v.pos);
                o.uv = v.uv;
                o.kind = v.kind.x;
                o.tint = v.tint;
                return o;
            }
            float band(float distance, float thickness) {
                return 1.0-smoothstep(0.0,thickness,abs(distance));
            }
            fixed4 frag(O i) : SV_Target {
                float2 p = i.uv * 2.0 - 1.0;
                float t = _Clock;
                float shine;
                if(i.kind < 1.5) {
                    // Lamp. A compact incandescent core and rotating diffraction rays.
                    float d = length(p);
                    float2 axis = float2(cos(t*.55),sin(t*.55));
                    float beam = band(dot(p,axis),.018) + band(dot(p,float2(-axis.y,axis.x)),.012);
                    shine = (0.32*beam + .18/(.13+d*d*9.0)) * saturate(1.0-d);
                } else if (i.kind < 2.5) {
                    // Portal. The rim rotates while the center remains visible.
                    float d = length(p);
                    float a = atan2(p.y,p.x+.00001);
                    float tide = sin(3.0*a + d*17.0 - t*2.7);
                    shine = band(d-.60-.043*tide,.10) * (.58+.27*tide)
                          + .42*band(d-.76-.02*sin(5.0*a+t*2.0),.026)
                          + .21*band(d-.61,.36);
                } else if (i.kind < 3.5) {
                    // The surface current is emitted exclusively by a solid bridge.
                    float w = sin(i.uv.x*13.0-t*3.4);
                    float pulse = band(frac(i.uv.x-t*.34)-.5,.19);
                    shine = .58*band(p.y-w*.15,.12)+.32*band(p.y,.92)*(.6+pulse)+pulse*.24;
                } else {
                    // A specular sweep follows the four faces of a cut crystal.
                    float face = abs(p.x)+abs(p.y);
                    float sweep = band(p.x+.36*p.y-lerp(-1.6,1.6,frac(t*.27)),.16);
                    shine = (sweep*.74+.34*band(face-.86,.055)) * saturate((1.0-face)*12.0);
                }
                return fixed4(i.tint.rgb, saturate(shine*i.tint.a));
            }
            ENDCG
        }
    }
}
