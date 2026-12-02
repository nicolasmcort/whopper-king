import React from 'react';
import { ClientPhoneIcon, ClientPhoneCallIcon, ClientWhatsAppIcon, ClientScheduleIcon } from '@/shared/components/ui/ClientUiIcons';
type LayerValue = string | number;
const absoluteLayer = (left: LayerValue, top: LayerValue, width: LayerValue, height: LayerValue, style: React.CSSProperties = {}): React.CSSProperties => ({
  position: "absolute",
  left,
  top,
  width,
  height,
  ...style
});
const fixedLayer = (width: LayerValue, height: LayerValue, style: React.CSSProperties = {}): React.CSSProperties => ({
  position: "relative",
  width,
  height,
  flexShrink: 0,
  ...style
});
const rootLayer = (width: LayerValue, height: LayerValue, style: React.CSSProperties = {}): React.CSSProperties => ({
  position: "relative",
  width,
  height,
  ...style
});
const font_Inter: React.CSSProperties = {
  fontFamily: "'Inter', system-ui, sans-serif"
};
const text3: React.CSSProperties = {
  whiteSpace: "nowrap",
  textOverflow: "ellipsis"
};
const row1: React.CSSProperties = {
  display: "flex",
  alignItems: "center"
};
const col1: React.CSSProperties = {
  display: "flex",
  flexDirection: "column"
};
const layout1: React.CSSProperties = {
  padding: "2px 0 0",
  boxSizing: "border-box"
};
const text1: React.CSSProperties = {
  color: "#635a52",
  fontWeight: 400,
  fontVariationSettings: "\"wght\" 400"
};
const row3: React.CSSProperties = {
  ...row1,
  justifyContent: "center"
};
const row4: React.CSSProperties = {
  ...row1,
  overflow: "hidden"
};
const text2: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 600,
  fontVariationSettings: "\"wght\" 600",
  lineHeight: "20px"
};
const row2: React.CSSProperties = {
  ...row1,
  alignItems: "center",
  minWidth: 0,
  minHeight: 56,
  padding: "10px 0",
  boxSizing: "border-box",
  justifyContent: "space-between",
  overflow: "visible",
  gap: 4
};
const font_Inter_13: React.CSSProperties = {
  ...font_Inter,
  ...text1,
  fontSize: 13,
  lineHeight: "20px",
  whiteSpace: "normal",
  overflow: "visible",
  paddingBottom: 2
};
export function Contactos() {
  return <>
    <svg aria-hidden="true" data-mp-layer-tree-ignore="true" style={{
      position: "absolute",
      width: 0,
      height: 0,
      overflow: "hidden"
    }}>
      <defs>
        <path id="figma-vector-466" d="M4.6 6L0 1.4L1.4 0L7.4 6L1.4 12L0 10.6L4.6 6Z" fillRule="nonzero" />
        <path id="figma-vector-477" d="M0 0L144 0L144 4L0 4L0 0Z" fillRule="nonzero" />
      </defs>
    </svg>
  <div data-figma-id="342:1999" style={{
      position: "relative",
      width: "100%",
      maxWidth: 402,
      overflow: "visible",
    }}>
    {/* Scrim lo aporta App; este nodo queda vacío a propósito */}
    <div data-figma-id="342:2000" data-proto-dead="1" style={{ display: "none" }} />
    <div data-figma-id="342:2001" style={{
        background: "#fffcf8",
        boxShadow: "inset 0 0 0 1px rgba(0, 0, 0, 0.32), 0px 8px 10px -6px rgba(0, 0, 0, 0.1), 0px 20px 25px -5px rgba(0, 0, 0, 0.1)",
        borderRadius: "24px 24px 0 0",
        ...col1,
        overflow: "auto",
        padding: "0 0 12px",
        boxSizing: "border-box",
        position: "relative",
        width: "100%",
        minHeight: 0,
        height: "auto",
        maxHeight: "85dvh",
      }}>
      <div data-figma-id="342:2002" style={{
          minWidth: 0,
          display: "flex",
          padding: "12px 0 8px",
          boxSizing: "border-box",
          justifyContent: "center",
          position: "relative",
          height: 24,
          flexShrink: 0,
          alignSelf: "stretch"
        }}>
        <div data-figma-id="342:2003" style={fixedLayer(36, 4, {
            background: "#d1c7bd",
            borderRadius: 9999
          })} />
      </div>
      <div data-figma-id="342:2004" style={{
          minWidth: 0,
          position: "relative",
          height: "auto",
          paddingBottom: 8,
          flexShrink: 0,
          alignSelf: "stretch",
          display: "flex",
          flexDirection: "column",
        }}>
        <div data-figma-id="342:2005" style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            padding: "0 24px 12px",
            boxSizing: "border-box",
            position: "relative",
            width: "100%",
            height: "max-content",
            flexShrink: 0,
          }}>
          <span data-figma-id="342:2008" style={{
              ...font_Inter,
              color: "#29241f",
              whiteSpace: "normal",
              fontSize: 22,
              fontWeight: 700,
              lineHeight: "30px",
              letterSpacing: "-0.44px",
              position: "relative",
              width: "100%",
              display: "block",
            }}>
            {"Contactos"}
          </span>
          <span data-figma-id="342:2011" style={{
              ...font_Inter,
              ...text1,
              whiteSpace: "normal",
              fontSize: 15,
              lineHeight: "21px",
              position: "relative",
              width: "100%",
              display: "block",
            }}>
            {"¿Tienes una duda con tu pedido? Escríbenos o llámanos."}
          </span>
        </div>
        <div data-figma-id="342:2012" style={{
            ...col1,
            position: "relative",
            width: "calc(100% - 48px)",
            maxWidth: 350,
            height: "max-content",
            margin: "0 auto",
            boxSizing: "border-box",
            overflow: "visible"
          }}>
          <div data-figma-id="342:2013" style={{
              ...row2,
              position: "relative",
              height: "max-content",
              flexShrink: 0,
              alignSelf: "stretch"
            }}>
            <div data-figma-id="342:2014" style={{
                ...row1,
                position: "relative",
                flex: "1 1 auto",
                minWidth: 0,
                maxWidth: "calc(100% - 40px)",
                height: "max-content",
                gap: 14
              }}>
              <div data-figma-id="585:2504" style={fixedLayer(40, 40, {
                  background: "#ebf7ee",
                  borderRadius: 9999,
                  ...row3
                })}>
                <div data-figma-id="585:2505" style={fixedLayer(40, 40, {
                    overflow: "visible",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  })}>
                  <ClientWhatsAppIcon size={40} color="#16a34a" />
                </div>
              </div>
              <div data-figma-id="342:2018" style={{
                  ...col1,
                  position: "relative",
                  flex: 1,
                  minWidth: 0,
                  height: "max-content"
                }}>
                <div data-figma-id="342:2019" style={{
                    position: "relative",
                    width: "100%",
                    minHeight: 22,
                    flexShrink: 0
                  }}>
                  <span data-figma-id="342:2020" style={{
                      ...font_Inter,
                      ...text2,
                      color: "#29241f",
                      whiteSpace: "normal",
                      display: "block",
                      width: "100%"
                    }}>
                    {"Escríbenos por WhatsApp"}
                  </span>
                </div>
                <div data-figma-id="342:2021" style={{
                    ...col1,
                    ...layout1,
                    position: "relative",
                    width: "100%",
                    height: "max-content"
                  }}>
                  <div data-figma-id="342:2022" style={{
                      position: "relative",
                      width: "100%",
                      height: "max-content"
                    }}>
                    <span data-figma-id="342:2023" style={{
                        ...font_Inter_13,
                        position: "relative",
                        display: "block",
                        width: "100%"
                      }}>
                      {"Respuesta más rápida"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div data-figma-id="342:2024" style={fixedLayer(43, 44)}>
              <svg data-figma-id="342:2025" viewBox="0 0 7.4 12" preserveAspectRatio="none" style={absoluteLayer(18, 16, 7, 11)}>
                <use href="#figma-vector-466" fill="#635a52" />
              </svg>
            </div>
          </div>
          <div data-figma-id="342:2027" style={{
              background: "#ebe4dc",
              minWidth: 0,
              position: "relative",
              height: 1,
              flexShrink: 0,
              alignSelf: "stretch"
            }} />
          <div data-figma-id="342:2028" style={{
              ...row2,
              position: "relative",
              height: "max-content",
              flexShrink: 0,
              alignSelf: "stretch"
            }}>
            <div data-figma-id="342:2029" style={{
                ...row1,
                position: "relative",
                flex: "1 1 auto",
                minWidth: 0,
                maxWidth: "calc(100% - 40px)",
                height: "max-content",
                gap: 14
              }}>
              <div data-figma-id="342:2030" style={fixedLayer(40, 40, {
                  background: "rgba(26, 80, 243, 0.14)",
                  borderRadius: 9999,
                  ...row3
                })}>
                <div data-figma-id="342:2031" style={fixedLayer(16.5, 16.5, {
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center"
                  })}>
                  <ClientPhoneCallIcon size={16.5} color="#1a50f3" />
                </div>
              </div>
              <div data-figma-id="342:2033" style={{
                  ...col1,
                  position: "relative",
                  flex: 1,
                  minWidth: 0,
                  height: "max-content"
                }}>
                <div data-figma-id="342:2034" style={{
                    position: "relative",
                    width: "100%",
                    minHeight: 22,
                    flexShrink: 0
                  }}>
                  <span data-figma-id="342:2035" style={{
                      ...font_Inter,
                      ...text2,
                      color: "#29241f",
                      whiteSpace: "normal",
                      display: "block",
                      width: "100%"
                    }}>
                    {"Llamar al restaurante"}
                  </span>
                </div>
                <div data-figma-id="342:2036" style={{
                    ...col1,
                    ...layout1,
                    minWidth: 0,
                    position: "relative",
                    height: "max-content",
                    flexShrink: 0,
                    alignSelf: "stretch"
                  }}>
                  <span data-figma-id="342:2037" style={{
                      ...font_Inter_13,
                      position: "relative",
                      width: "100%",
                      display: "block"
                    }}>
                    {"Línea del local +57 323 5073227"}
                  </span>
                </div>
              </div>
            </div>
            <div data-figma-id="342:2038" style={fixedLayer(43, 44)}>
              <svg data-figma-id="342:2039" viewBox="0 0 7.4 12" preserveAspectRatio="none" style={absoluteLayer(18, 16, 7, 11)}>
                <use href="#figma-vector-466" fill="#635a52" />
              </svg>
            </div>
          </div>
          <div data-figma-id="342:2041" style={{
              background: "#ebe4dc",
              minWidth: 0,
              position: "relative",
              height: 1,
              flexShrink: 0,
              alignSelf: "stretch"
            }} />
          <div data-figma-id="342:2042" style={{
              ...row2,
              position: "relative",
              height: "max-content",
              flexShrink: 0,
              alignSelf: "stretch"
            }}>
            <div data-figma-id="342:2043" style={{
                ...row1,
                position: "relative",
                flex: "1 1 auto",
                minWidth: 0,
                maxWidth: "calc(100% - 40px)",
                height: "max-content",
                gap: 14
              }}>
              <div data-figma-id="342:2044" style={fixedLayer(40, 40, {
                  background: "#f5efe7",
                  borderRadius: 9999,
                  ...row3
                })}>
                <div data-figma-id="342:2045" style={fixedLayer("max-content", 20, col1)}>
                  <div data-figma-id="802:4016" style={fixedLayer(20, 20, {
                      overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center"
                    })}>
                    <ClientPhoneIcon size={18} color="#b83d2c" />
                  </div>
                </div>
              </div>
              <div data-figma-id="342:2047" style={{
                  ...col1,
                  position: "relative",
                  flex: 1,
                  minWidth: 0,
                  height: "max-content"
                }}>
                <div data-figma-id="342:2048" style={{
                    minWidth: 0,
                    position: "relative",
                    minHeight: 22,
                    flexShrink: 0,
                    alignSelf: "stretch"
                  }}>
                  <span data-figma-id="342:2049" style={{
                      ...font_Inter,
                      ...text2,
                      color: "#29241f",
                      whiteSpace: "normal",
                      display: "block",
                      width: "100%"
                    }}>
                    {"Llamar al celular"}
                  </span>
                </div>
                <div data-figma-id="342:2050" style={{
                    ...col1,
                    ...layout1,
                    minWidth: 0,
                    position: "relative",
                    height: "max-content",
                    flexShrink: 0,
                    alignSelf: "stretch"
                  }}>
                  <div data-figma-id="342:2051" style={{
                      minWidth: 0,
                      position: "relative",
                      height: "max-content",
                      flexShrink: 0,
                      alignSelf: "stretch"
                    }}>
                    <span data-figma-id="342:2052" style={{
                        ...font_Inter_13,
                        position: "relative",
                        display: "block",
                        width: "100%"
                      }}>
                      {"+57 323 5073227"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div data-figma-id="342:2053" style={fixedLayer(43, 44)}>
              <svg data-figma-id="342:2054" viewBox="0 0 7.4 12" preserveAspectRatio="none" style={absoluteLayer(18, 16, 7, 11)}>
                <use href="#figma-vector-466" fill="#635a52" />
              </svg>
            </div>
          </div>
        </div>
        <div data-figma-id="342:2056" style={{
            background: "#f5efe7",
            borderRadius: 12,
            ...row1,
            alignItems: "center",
            padding: 14,
            boxSizing: "border-box",
            gap: 12,
            position: "relative",
            width: "100%",
            maxWidth: 350,
            height: "max-content",
            margin: "16px auto 0"
          }}>
          <div data-figma-id="342:2057" style={fixedLayer(36, 36, {
              background: "#ffffff",
              borderRadius: 9999,
              ...row3
            })}>
            <div data-figma-id="342:2058" style={fixedLayer(16.667, 16.667, {
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              })}>
              <ClientScheduleIcon size={16.667} color="#b83d2c" />
            </div>
          </div>
          <div data-figma-id="342:2060" style={{
              ...col1,
              position: "relative",
              flex: 1,
              minWidth: 0,
              height: "max-content",
              gap: 4
            }}>
            <div data-figma-id="342:2061" style={{
                ...col1,
                position: "relative",
                width: "100%",
                height: "max-content"
              }}>
              <span data-figma-id="342:2062" style={{
                  ...font_Inter,
                  color: "#29241f",
                  whiteSpace: "normal",
                  fontSize: 13,
                  fontWeight: 500,
                  fontVariationSettings: "\"wght\" 500",
                  lineHeight: "18px",
                  display: "block",
                  width: "100%"
                }}>
                {"Atendemos todos los días de 11:00 a. m. a 9:00 p.m."}
              </span>
            </div>
            <div data-figma-id="342:2063" style={{
                ...col1,
                ...layout1,
                position: "relative",
                width: "100%",
                height: "max-content"
              }}>
              <div data-figma-id="342:2064" style={{
                  ...col1,
                  minWidth: 0,
                  position: "relative",
                  height: "max-content",
                  flexShrink: 0,
                  alignSelf: "stretch"
                }}>
                <span data-figma-id="342:2065" style={{
                    ...font_Inter,
                    ...text1,
                    whiteSpace: "normal",
                    fontSize: 12,
                    lineHeight: "16px",
                    display: "block",
                    width: "100%"
                  }}>
                  {"Whopper King · Las Cuadras · Pasto · Nariño"}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div data-figma-id="342:2066" style={{
            ...row1,
            minWidth: 0,
            minHeight: 44,
            padding: "12px 24px 4px",
            boxSizing: "border-box",
            justifyContent: "center",
            position: "relative",
            width: "100%",
            height: "auto",
            marginTop: 4
          }}>
          <span data-figma-id="342:2067" style={{
              ...font_Inter,
              ...text2,
              color: "#635a52",
              whiteSpace: "pre",
              textAlign: "center",
              ...row3,
              position: "relative",
              flexShrink: 0
            }}>
            {"Cerrar"}
          </span>
        </div>
        <svg data-figma-id="342:2068" data-proto-home-indicator="1" viewBox="0 0 144 4" preserveAspectRatio="none" aria-hidden style={{
            display: "none",
          }}>
          <use href="#figma-vector-477" fill="#1c1917" />
        </svg>
      </div>
    </div>
  </div>
  </>;
}
export default Contactos;