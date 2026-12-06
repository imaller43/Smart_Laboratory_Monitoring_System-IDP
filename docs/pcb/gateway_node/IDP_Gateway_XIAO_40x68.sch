<?xml version="1.0" encoding="utf-8"?>
<eagle version="7.7.0"><drawing>
<settings><setting alwaysvectorfont="no"/><setting verticaltext="up"/></settings>
<grid distance="0.1" unitdist="inch" unit="inch" style="lines" multiple="1" display="no" altdistance="0.01" altunitdist="inch" altunit="inch"/>
<layers>
<layer number="1" name="Top" color="4" fill="1" visible="yes" active="yes"/>
<layer number="16" name="Bottom" color="1" fill="1" visible="yes" active="yes"/>
<layer number="17" name="Pads" color="2" fill="1" visible="yes" active="yes"/>
<layer number="18" name="Vias" color="2" fill="1" visible="yes" active="yes"/>
<layer number="19" name="Unrouted" color="6" fill="1" visible="yes" active="yes"/>
<layer number="20" name="Dimension" color="15" fill="1" visible="yes" active="yes"/>
<layer number="21" name="tPlace" color="7" fill="1" visible="yes" active="yes"/>
<layer number="22" name="bPlace" color="7" fill="1" visible="yes" active="yes"/>
<layer number="25" name="tNames" color="7" fill="1" visible="yes" active="yes"/>
<layer number="26" name="bNames" color="7" fill="1" visible="yes" active="yes"/>
<layer number="27" name="tValues" color="7" fill="1" visible="yes" active="yes"/>
<layer number="28" name="bValues" color="7" fill="1" visible="yes" active="yes"/>
<layer number="45" name="Holes" color="7" fill="1" visible="yes" active="yes"/>
<layer number="51" name="tDocu" color="7" fill="1" visible="yes" active="yes"/>
<layer number="91" name="Nets" color="2" fill="1" visible="yes" active="yes"/>
<layer number="92" name="Busses" color="1" fill="1" visible="yes" active="yes"/>
<layer number="93" name="Pins" color="2" fill="1" visible="no" active="yes"/>
<layer number="94" name="Symbols" color="4" fill="1" visible="yes" active="yes"/>
<layer number="95" name="Names" color="7" fill="1" visible="yes" active="yes"/>
<layer number="96" name="Values" color="7" fill="1" visible="yes" active="yes"/>
</layers>
<schematic xreflabel="%F%N/%S.%C%R" xrefpart="/%S.%C%R">
<libraries><library name="IDP_Gateway_XIAO_v3">
<packages>
<package name="HDR_1X7">
<wire x1="-1.35" y1="1.27" x2="1.35" y2="1.27" width="0.15" layer="21"/>
<wire x1="1.35" y1="1.27" x2="1.35" y2="-16.51" width="0.15" layer="21"/>
<wire x1="1.35" y1="-16.51" x2="-1.35" y2="-16.51" width="0.15" layer="21"/>
<wire x1="-1.35" y1="-16.51" x2="-1.35" y2="1.27" width="0.15" layer="21"/>
<pad name="1" x="0" y="0" drill="1" diameter="1.75" shape="square"/>
<pad name="2" x="0" y="-2.54" drill="1" diameter="1.75" shape="round"/>
<pad name="3" x="0" y="-5.08" drill="1" diameter="1.75" shape="round"/>
<pad name="4" x="0" y="-7.62" drill="1" diameter="1.75" shape="round"/>
<pad name="5" x="0" y="-10.16" drill="1" diameter="1.75" shape="round"/>
<pad name="6" x="0" y="-12.7" drill="1" diameter="1.75" shape="round"/>
<pad name="7" x="0" y="-15.24" drill="1" diameter="1.75" shape="round"/>
<text x="-1.35" y="1.97" size="0.90" layer="25">&gt;NAME</text>
<text x="-1.35" y="-18.01" size="0.72" layer="27">&gt;VALUE</text>
</package>
<package name="HDR_1X3">
<wire x1="-1.35" y1="1.27" x2="1.35" y2="1.27" width="0.15" layer="21"/>
<wire x1="1.35" y1="1.27" x2="1.35" y2="-6.35" width="0.15" layer="21"/>
<wire x1="1.35" y1="-6.35" x2="-1.35" y2="-6.35" width="0.15" layer="21"/>
<wire x1="-1.35" y1="-6.35" x2="-1.35" y2="1.27" width="0.15" layer="21"/>
<pad name="1" x="0" y="0" drill="1" diameter="1.75" shape="square"/>
<pad name="2" x="0" y="-2.54" drill="1" diameter="1.75" shape="round"/>
<pad name="3" x="0" y="-5.08" drill="1" diameter="1.75" shape="round"/>
<text x="-1.35" y="1.97" size="0.90" layer="25">&gt;NAME</text>
<text x="-1.35" y="-7.85" size="0.72" layer="27">&gt;VALUE</text>
</package>
<package name="HDR_1X8">
<wire x1="-1.35" y1="1.27" x2="1.35" y2="1.27" width="0.15" layer="21"/>
<wire x1="1.35" y1="1.27" x2="1.35" y2="-19.05" width="0.15" layer="21"/>
<wire x1="1.35" y1="-19.05" x2="-1.35" y2="-19.05" width="0.15" layer="21"/>
<wire x1="-1.35" y1="-19.05" x2="-1.35" y2="1.27" width="0.15" layer="21"/>
<pad name="1" x="0" y="0" drill="1" diameter="1.75" shape="square"/>
<pad name="2" x="0" y="-2.54" drill="1" diameter="1.75" shape="round"/>
<pad name="3" x="0" y="-5.08" drill="1" diameter="1.75" shape="round"/>
<pad name="4" x="0" y="-7.62" drill="1" diameter="1.75" shape="round"/>
<pad name="5" x="0" y="-10.16" drill="1" diameter="1.75" shape="round"/>
<pad name="6" x="0" y="-12.7" drill="1" diameter="1.75" shape="round"/>
<pad name="7" x="0" y="-15.24" drill="1" diameter="1.75" shape="round"/>
<pad name="8" x="0" y="-17.78" drill="1" diameter="1.75" shape="round"/>
<text x="-1.35" y="1.97" size="0.90" layer="25">&gt;NAME</text>
<text x="-1.35" y="-20.55" size="0.72" layer="27">&gt;VALUE</text>
</package>
<package name="CAP_RAD_5MM_P254">
<circle x="0" y="0" radius="2.5" width="0.15" layer="21"/>
<text x="-1.8" y="0.8" size="1.2" layer="21">+</text>
<pad name="1" x="-1.27" y="0" drill="0.85" diameter="1.65" shape="square"/>
<pad name="2" x="1.27" y="0" drill="0.85" diameter="1.65" shape="round"/>
<text x="-2.5" y="3.2" size="0.90" layer="25">&gt;NAME</text>
<text x="-2.5" y="-4.1" size="0.72" layer="27">&gt;VALUE</text>
</package>
<package name="CAP_DISC_P254">
<circle x="0" y="0" radius="1.9" width="0.15" layer="21"/>
<pad name="1" x="-1.27" y="0" drill="0.85" diameter="1.65" shape="round"/>
<pad name="2" x="1.27" y="0" drill="0.85" diameter="1.65" shape="round"/>
<text x="-1.9" y="2.6" size="0.90" layer="25">&gt;NAME</text>
<text x="-1.9" y="-3.5" size="0.72" layer="27">&gt;VALUE</text>
</package>
</packages>
<symbols>
<symbol name="SYM_XIAO_C3_LEFT_7P">
<wire x1="0" y1="-2.54" x2="15.24" y2="-2.54" width="0.254" layer="94"/>
<wire x1="15.24" y1="-2.54" x2="15.24" y2="17.78" width="0.254" layer="94"/>
<wire x1="15.24" y1="17.78" x2="0" y2="17.78" width="0.254" layer="94"/>
<wire x1="0" y1="17.78" x2="0" y2="-2.54" width="0.254" layer="94"/>
<pin name="D0_GPIO2_STRAP" x="-5.08" y="15.24" length="middle" direction="pas"/>
<pin name="D1_GPIO3_RST" x="-5.08" y="12.7" length="middle" direction="pas"/>
<pin name="D2_GPIO4_SCK" x="-5.08" y="10.16" length="middle" direction="pas"/>
<pin name="D3_GPIO5_MISO" x="-5.08" y="7.62" length="middle" direction="pas"/>
<pin name="D4_GPIO6_MOSI" x="-5.08" y="5.08" length="middle" direction="pas"/>
<pin name="D5_GPIO7_CS" x="-5.08" y="2.54" length="middle" direction="pas"/>
<pin name="D6_GPIO21_NC" x="-5.08" y="0" length="middle" direction="pas"/>
<text x="0" y="18.58" size="1.5" layer="95">&gt;NAME</text>
<text x="0" y="-4.74" size="1.27" layer="96">&gt;VALUE</text>
</symbol>
<symbol name="SYM_XIAO_C3_RIGHT_7P">
<wire x1="0" y1="-2.54" x2="15.24" y2="-2.54" width="0.254" layer="94"/>
<wire x1="15.24" y1="-2.54" x2="15.24" y2="17.78" width="0.254" layer="94"/>
<wire x1="15.24" y1="17.78" x2="0" y2="17.78" width="0.254" layer="94"/>
<wire x1="0" y1="17.78" x2="0" y2="-2.54" width="0.254" layer="94"/>
<pin name="5V_VBUS_OUT" x="-5.08" y="15.24" length="middle" direction="pas"/>
<pin name="GND" x="-5.08" y="12.7" length="middle" direction="pas"/>
<pin name="3V3_UNLOADED" x="-5.08" y="10.16" length="middle" direction="pas"/>
<pin name="D10_GPIO10_DIO0" x="-5.08" y="7.62" length="middle" direction="pas"/>
<pin name="D9_GPIO9_STRAP" x="-5.08" y="5.08" length="middle" direction="pas"/>
<pin name="D8_GPIO8_STRAP" x="-5.08" y="2.54" length="middle" direction="pas"/>
<pin name="D7_GPIO20_NC" x="-5.08" y="0" length="middle" direction="pas"/>
<text x="0" y="18.58" size="1.5" layer="95">&gt;NAME</text>
<text x="0" y="-4.74" size="1.27" layer="96">&gt;VALUE</text>
</symbol>
<symbol name="SYM_AMS1117_3P_HDR">
<wire x1="0" y1="-2.54" x2="15.24" y2="-2.54" width="0.254" layer="94"/>
<wire x1="15.24" y1="-2.54" x2="15.24" y2="7.62" width="0.254" layer="94"/>
<wire x1="15.24" y1="7.62" x2="0" y2="7.62" width="0.254" layer="94"/>
<wire x1="0" y1="7.62" x2="0" y2="-2.54" width="0.254" layer="94"/>
<pin name="IN_5V" x="-5.08" y="5.08" length="middle" direction="pas"/>
<pin name="GND" x="-5.08" y="2.54" length="middle" direction="pas"/>
<pin name="OUT_3V3" x="-5.08" y="0" length="middle" direction="pas"/>
<text x="0" y="8.42" size="1.5" layer="95">&gt;NAME</text>
<text x="0" y="-4.74" size="1.27" layer="96">&gt;VALUE</text>
</symbol>
<symbol name="SYM_LORA02_J1_TOP8">
<wire x1="0" y1="-2.54" x2="15.24" y2="-2.54" width="0.254" layer="94"/>
<wire x1="15.24" y1="-2.54" x2="15.24" y2="20.32" width="0.254" layer="94"/>
<wire x1="15.24" y1="20.32" x2="0" y2="20.32" width="0.254" layer="94"/>
<wire x1="0" y1="20.32" x2="0" y2="-2.54" width="0.254" layer="94"/>
<pin name="GND_J1_1" x="-5.08" y="17.78" length="middle" direction="pas"/>
<pin name="NSS" x="-5.08" y="15.24" length="middle" direction="pas"/>
<pin name="MOSI" x="-5.08" y="12.7" length="middle" direction="pas"/>
<pin name="MISO" x="-5.08" y="10.16" length="middle" direction="pas"/>
<pin name="SCK" x="-5.08" y="7.62" length="middle" direction="pas"/>
<pin name="DIO5_NC" x="-5.08" y="5.08" length="middle" direction="pas"/>
<pin name="DIO4_NC" x="-5.08" y="2.54" length="middle" direction="pas"/>
<pin name="GND_J1_8" x="-5.08" y="0" length="middle" direction="pas"/>
<text x="0" y="21.12" size="1.5" layer="95">&gt;NAME</text>
<text x="0" y="-4.74" size="1.27" layer="96">&gt;VALUE</text>
</symbol>
<symbol name="SYM_LORA02_J2_BOT8">
<wire x1="0" y1="-2.54" x2="15.24" y2="-2.54" width="0.254" layer="94"/>
<wire x1="15.24" y1="-2.54" x2="15.24" y2="20.32" width="0.254" layer="94"/>
<wire x1="15.24" y1="20.32" x2="0" y2="20.32" width="0.254" layer="94"/>
<wire x1="0" y1="20.32" x2="0" y2="-2.54" width="0.254" layer="94"/>
<pin name="GND_J2_1" x="-5.08" y="17.78" length="middle" direction="pas"/>
<pin name="GND_J2_2" x="-5.08" y="15.24" length="middle" direction="pas"/>
<pin name="3V3" x="-5.08" y="12.7" length="middle" direction="pas"/>
<pin name="RST" x="-5.08" y="10.16" length="middle" direction="pas"/>
<pin name="DIO0" x="-5.08" y="7.62" length="middle" direction="pas"/>
<pin name="DIO1_NC" x="-5.08" y="5.08" length="middle" direction="pas"/>
<pin name="DIO2_NC" x="-5.08" y="2.54" length="middle" direction="pas"/>
<pin name="DIO3_NC" x="-5.08" y="0" length="middle" direction="pas"/>
<text x="0" y="21.12" size="1.5" layer="95">&gt;NAME</text>
<text x="0" y="-4.74" size="1.27" layer="96">&gt;VALUE</text>
</symbol>
<symbol name="SYM_CAP_POL_254">
<wire x1="0" y1="-2.54" x2="15.24" y2="-2.54" width="0.254" layer="94"/>
<wire x1="15.24" y1="-2.54" x2="15.24" y2="5.08" width="0.254" layer="94"/>
<wire x1="15.24" y1="5.08" x2="0" y2="5.08" width="0.254" layer="94"/>
<wire x1="0" y1="5.08" x2="0" y2="-2.54" width="0.254" layer="94"/>
<pin name="POS" x="-5.08" y="2.54" length="middle" direction="pas"/>
<pin name="NEG" x="-5.08" y="0" length="middle" direction="pas"/>
<text x="0" y="5.88" size="1.5" layer="95">&gt;NAME</text>
<text x="0" y="-4.74" size="1.27" layer="96">&gt;VALUE</text>
</symbol>
<symbol name="SYM_CAP_CER_254">
<wire x1="0" y1="-2.54" x2="15.24" y2="-2.54" width="0.254" layer="94"/>
<wire x1="15.24" y1="-2.54" x2="15.24" y2="5.08" width="0.254" layer="94"/>
<wire x1="15.24" y1="5.08" x2="0" y2="5.08" width="0.254" layer="94"/>
<wire x1="0" y1="5.08" x2="0" y2="-2.54" width="0.254" layer="94"/>
<pin name="P1" x="-5.08" y="2.54" length="middle" direction="pas"/>
<pin name="P2" x="-5.08" y="0" length="middle" direction="pas"/>
<text x="0" y="5.88" size="1.5" layer="95">&gt;NAME</text>
<text x="0" y="-4.74" size="1.27" layer="96">&gt;VALUE</text>
</symbol>
</symbols><devicesets>
<deviceset name="XIAO_C3_LEFT_7P" prefix="J" uservalue="yes">
<gates><gate name="G$1" symbol="SYM_XIAO_C3_LEFT_7P" x="0" y="0"/></gates>
<devices><device name="" package="HDR_1X7"><connects>
<connect gate="G$1" pin="D0_GPIO2_STRAP" pad="1"/>
<connect gate="G$1" pin="D1_GPIO3_RST" pad="2"/>
<connect gate="G$1" pin="D2_GPIO4_SCK" pad="3"/>
<connect gate="G$1" pin="D3_GPIO5_MISO" pad="4"/>
<connect gate="G$1" pin="D4_GPIO6_MOSI" pad="5"/>
<connect gate="G$1" pin="D5_GPIO7_CS" pad="6"/>
<connect gate="G$1" pin="D6_GPIO21_NC" pad="7"/>
</connects><technologies><technology name=""/></technologies></device></devices></deviceset>
<deviceset name="XIAO_C3_RIGHT_7P" prefix="J" uservalue="yes">
<gates><gate name="G$1" symbol="SYM_XIAO_C3_RIGHT_7P" x="0" y="0"/></gates>
<devices><device name="" package="HDR_1X7"><connects>
<connect gate="G$1" pin="5V_VBUS_OUT" pad="1"/>
<connect gate="G$1" pin="GND" pad="2"/>
<connect gate="G$1" pin="3V3_UNLOADED" pad="3"/>
<connect gate="G$1" pin="D10_GPIO10_DIO0" pad="4"/>
<connect gate="G$1" pin="D9_GPIO9_STRAP" pad="5"/>
<connect gate="G$1" pin="D8_GPIO8_STRAP" pad="6"/>
<connect gate="G$1" pin="D7_GPIO20_NC" pad="7"/>
</connects><technologies><technology name=""/></technologies></device></devices></deviceset>
<deviceset name="AMS1117_3P_HDR" prefix="J" uservalue="yes">
<gates><gate name="G$1" symbol="SYM_AMS1117_3P_HDR" x="0" y="0"/></gates>
<devices><device name="" package="HDR_1X3"><connects>
<connect gate="G$1" pin="IN_5V" pad="1"/>
<connect gate="G$1" pin="GND" pad="2"/>
<connect gate="G$1" pin="OUT_3V3" pad="3"/>
</connects><technologies><technology name=""/></technologies></device></devices></deviceset>
<deviceset name="LORA02_J1_TOP8" prefix="J" uservalue="yes">
<gates><gate name="G$1" symbol="SYM_LORA02_J1_TOP8" x="0" y="0"/></gates>
<devices><device name="" package="HDR_1X8"><connects>
<connect gate="G$1" pin="GND_J1_1" pad="1"/>
<connect gate="G$1" pin="NSS" pad="2"/>
<connect gate="G$1" pin="MOSI" pad="3"/>
<connect gate="G$1" pin="MISO" pad="4"/>
<connect gate="G$1" pin="SCK" pad="5"/>
<connect gate="G$1" pin="DIO5_NC" pad="6"/>
<connect gate="G$1" pin="DIO4_NC" pad="7"/>
<connect gate="G$1" pin="GND_J1_8" pad="8"/>
</connects><technologies><technology name=""/></technologies></device></devices></deviceset>
<deviceset name="LORA02_J2_BOT8" prefix="J" uservalue="yes">
<gates><gate name="G$1" symbol="SYM_LORA02_J2_BOT8" x="0" y="0"/></gates>
<devices><device name="" package="HDR_1X8"><connects>
<connect gate="G$1" pin="GND_J2_1" pad="1"/>
<connect gate="G$1" pin="GND_J2_2" pad="2"/>
<connect gate="G$1" pin="3V3" pad="3"/>
<connect gate="G$1" pin="RST" pad="4"/>
<connect gate="G$1" pin="DIO0" pad="5"/>
<connect gate="G$1" pin="DIO1_NC" pad="6"/>
<connect gate="G$1" pin="DIO2_NC" pad="7"/>
<connect gate="G$1" pin="DIO3_NC" pad="8"/>
</connects><technologies><technology name=""/></technologies></device></devices></deviceset>
<deviceset name="CAP_POL_254" prefix="J" uservalue="yes">
<gates><gate name="G$1" symbol="SYM_CAP_POL_254" x="0" y="0"/></gates>
<devices><device name="" package="CAP_RAD_5MM_P254"><connects>
<connect gate="G$1" pin="POS" pad="1"/>
<connect gate="G$1" pin="NEG" pad="2"/>
</connects><technologies><technology name=""/></technologies></device></devices></deviceset>
<deviceset name="CAP_CER_254" prefix="J" uservalue="yes">
<gates><gate name="G$1" symbol="SYM_CAP_CER_254" x="0" y="0"/></gates>
<devices><device name="" package="CAP_DISC_P254"><connects>
<connect gate="G$1" pin="P1" pad="1"/>
<connect gate="G$1" pin="P2" pad="2"/>
</connects><technologies><technology name=""/></technologies></device></devices></deviceset>
</devicesets></library></libraries><attributes/><variantdefs/>
<classes><class number="0" name="default" width="0.3" drill="0"/><class number="1" name="power" width="1.0" drill="0"/></classes>
<parts>
<part name="U_XIAO_L" library="IDP_Gateway_XIAO_v3" deviceset="XIAO_C3_LEFT_7P" device="" value="XIAO_C3_L"/>
<part name="U_XIAO_R" library="IDP_Gateway_XIAO_v3" deviceset="XIAO_C3_RIGHT_7P" device="" value="XIAO_C3_R"/>
<part name="C1_GW" library="IDP_Gateway_XIAO_v3" deviceset="CAP_POL_254" device="" value="10uF"/>
<part name="C2_GW" library="IDP_Gateway_XIAO_v3" deviceset="CAP_CER_254" device="" value="100nF"/>
<part name="C3_GW" library="IDP_Gateway_XIAO_v3" deviceset="CAP_POL_254" device="" value="22uF_Tant"/>
<part name="C4_GW" library="IDP_Gateway_XIAO_v3" deviceset="CAP_CER_254" device="" value="100nF_RF"/>
<part name="J_GW_AMS" library="IDP_Gateway_XIAO_v3" deviceset="AMS1117_3P_HDR" device="" value="AMS1117_3V3"/>
<part name="U_GW_LORA_J1" library="IDP_Gateway_XIAO_v3" deviceset="LORA02_J1_TOP8" device="" value="LORA02_J1"/>
<part name="U_GW_LORA_J2" library="IDP_Gateway_XIAO_v3" deviceset="LORA02_J2_BOT8" device="" value="LORA02_J2"/>
</parts><sheets><sheet><plain>
<text x="10" y="208" size="3.2" layer="94">IDP Lab Safety - Gateway Node v3.0 (Seeed XIAO + Plug-In 16P LoRa-02, 40x68mm)</text>
</plain><instances>
<instance part="U_XIAO_L" gate="G$1" x="30.48" y="160.02"/>
<instance part="U_XIAO_R" gate="G$1" x="76.2" y="160.02"/>
<instance part="C1_GW" gate="G$1" x="127" y="172.72"/>
<instance part="C2_GW" gate="G$1" x="127" y="157.48"/>
<instance part="C3_GW" gate="G$1" x="127" y="142.24"/>
<instance part="C4_GW" gate="G$1" x="127" y="127"/>
<instance part="J_GW_AMS" gate="G$1" x="127" y="109.22"/>
<instance part="U_GW_LORA_J1" gate="G$1" x="177.8" y="157.48"/>
<instance part="U_GW_LORA_J2" gate="G$1" x="223.52" y="157.48"/>
</instances><busses/><nets>
<net name="+5V_XIAO_VBUS" class="1">
<segment><pinref part="U_XIAO_R" gate="G$1" pin="5V_VBUS_OUT"/>
<wire x1="71.12" y1="175.26" x2="63.5" y2="175.26" width="0.1524" layer="91"/>
<label x="63.5" y="175.26" size="1.27" layer="95"/></segment>
<segment><pinref part="C1_GW" gate="G$1" pin="POS"/>
<wire x1="121.92" y1="175.26" x2="114.3" y2="175.26" width="0.1524" layer="91"/>
<label x="114.3" y="175.26" size="1.27" layer="95"/></segment>
<segment><pinref part="C2_GW" gate="G$1" pin="P1"/>
<wire x1="121.92" y1="160.02" x2="114.3" y2="160.02" width="0.1524" layer="91"/>
<label x="114.3" y="160.02" size="1.27" layer="95"/></segment>
<segment><pinref part="J_GW_AMS" gate="G$1" pin="IN_5V"/>
<wire x1="121.92" y1="114.3" x2="114.3" y2="114.3" width="0.1524" layer="91"/>
<label x="114.3" y="114.3" size="1.27" layer="95"/></segment>
</net>
<net name="+3V3_GW_LORA" class="1">
<segment><pinref part="J_GW_AMS" gate="G$1" pin="OUT_3V3"/>
<wire x1="121.92" y1="109.22" x2="114.3" y2="109.22" width="0.1524" layer="91"/>
<label x="114.3" y="109.22" size="1.27" layer="95"/></segment>
<segment><pinref part="C3_GW" gate="G$1" pin="POS"/>
<wire x1="121.92" y1="144.78" x2="114.3" y2="144.78" width="0.1524" layer="91"/>
<label x="114.3" y="144.78" size="1.27" layer="95"/></segment>
<segment><pinref part="C4_GW" gate="G$1" pin="P1"/>
<wire x1="121.92" y1="129.54" x2="114.3" y2="129.54" width="0.1524" layer="91"/>
<label x="114.3" y="129.54" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J2" gate="G$1" pin="3V3"/>
<wire x1="218.44" y1="170.18" x2="210.82" y2="170.18" width="0.1524" layer="91"/>
<label x="210.82" y="170.18" size="1.27" layer="95"/></segment>
</net>
<net name="GND" class="1">
<segment><pinref part="U_XIAO_R" gate="G$1" pin="GND"/>
<wire x1="71.12" y1="172.72" x2="63.5" y2="172.72" width="0.1524" layer="91"/>
<label x="63.5" y="172.72" size="1.27" layer="95"/></segment>
<segment><pinref part="C1_GW" gate="G$1" pin="NEG"/>
<wire x1="121.92" y1="172.72" x2="114.3" y2="172.72" width="0.1524" layer="91"/>
<label x="114.3" y="172.72" size="1.27" layer="95"/></segment>
<segment><pinref part="C2_GW" gate="G$1" pin="P2"/>
<wire x1="121.92" y1="157.48" x2="114.3" y2="157.48" width="0.1524" layer="91"/>
<label x="114.3" y="157.48" size="1.27" layer="95"/></segment>
<segment><pinref part="J_GW_AMS" gate="G$1" pin="GND"/>
<wire x1="121.92" y1="111.76" x2="114.3" y2="111.76" width="0.1524" layer="91"/>
<label x="114.3" y="111.76" size="1.27" layer="95"/></segment>
<segment><pinref part="C3_GW" gate="G$1" pin="NEG"/>
<wire x1="121.92" y1="142.24" x2="114.3" y2="142.24" width="0.1524" layer="91"/>
<label x="114.3" y="142.24" size="1.27" layer="95"/></segment>
<segment><pinref part="C4_GW" gate="G$1" pin="P2"/>
<wire x1="121.92" y1="127" x2="114.3" y2="127" width="0.1524" layer="91"/>
<label x="114.3" y="127" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J1" gate="G$1" pin="GND_J1_1"/>
<wire x1="172.72" y1="175.26" x2="165.1" y2="175.26" width="0.1524" layer="91"/>
<label x="165.1" y="175.26" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J1" gate="G$1" pin="GND_J1_8"/>
<wire x1="172.72" y1="157.48" x2="165.1" y2="157.48" width="0.1524" layer="91"/>
<label x="165.1" y="157.48" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J2" gate="G$1" pin="GND_J2_1"/>
<wire x1="218.44" y1="175.26" x2="210.82" y2="175.26" width="0.1524" layer="91"/>
<label x="210.82" y="175.26" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J2" gate="G$1" pin="GND_J2_2"/>
<wire x1="218.44" y1="172.72" x2="210.82" y2="172.72" width="0.1524" layer="91"/>
<label x="210.82" y="172.72" size="1.27" layer="95"/></segment>
</net>
<net name="GW_LORA_CS_D5" class="0">
<segment><pinref part="U_XIAO_L" gate="G$1" pin="D5_GPIO7_CS"/>
<wire x1="25.4" y1="162.56" x2="17.78" y2="162.56" width="0.1524" layer="91"/>
<label x="17.78" y="162.56" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J1" gate="G$1" pin="NSS"/>
<wire x1="172.72" y1="172.72" x2="165.1" y2="172.72" width="0.1524" layer="91"/>
<label x="165.1" y="172.72" size="1.27" layer="95"/></segment>
</net>
<net name="GW_LORA_MOSI_D4" class="0">
<segment><pinref part="U_XIAO_L" gate="G$1" pin="D4_GPIO6_MOSI"/>
<wire x1="25.4" y1="165.1" x2="17.78" y2="165.1" width="0.1524" layer="91"/>
<label x="17.78" y="165.1" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J1" gate="G$1" pin="MOSI"/>
<wire x1="172.72" y1="170.18" x2="165.1" y2="170.18" width="0.1524" layer="91"/>
<label x="165.1" y="170.18" size="1.27" layer="95"/></segment>
</net>
<net name="GW_LORA_MISO_D3" class="0">
<segment><pinref part="U_XIAO_L" gate="G$1" pin="D3_GPIO5_MISO"/>
<wire x1="25.4" y1="167.64" x2="17.78" y2="167.64" width="0.1524" layer="91"/>
<label x="17.78" y="167.64" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J1" gate="G$1" pin="MISO"/>
<wire x1="172.72" y1="167.64" x2="165.1" y2="167.64" width="0.1524" layer="91"/>
<label x="165.1" y="167.64" size="1.27" layer="95"/></segment>
</net>
<net name="GW_LORA_SCK_D2" class="0">
<segment><pinref part="U_XIAO_L" gate="G$1" pin="D2_GPIO4_SCK"/>
<wire x1="25.4" y1="170.18" x2="17.78" y2="170.18" width="0.1524" layer="91"/>
<label x="17.78" y="170.18" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J1" gate="G$1" pin="SCK"/>
<wire x1="172.72" y1="165.1" x2="165.1" y2="165.1" width="0.1524" layer="91"/>
<label x="165.1" y="165.1" size="1.27" layer="95"/></segment>
</net>
<net name="GW_LORA_RST_D1" class="0">
<segment><pinref part="U_XIAO_L" gate="G$1" pin="D1_GPIO3_RST"/>
<wire x1="25.4" y1="172.72" x2="17.78" y2="172.72" width="0.1524" layer="91"/>
<label x="17.78" y="172.72" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J2" gate="G$1" pin="RST"/>
<wire x1="218.44" y1="167.64" x2="210.82" y2="167.64" width="0.1524" layer="91"/>
<label x="210.82" y="167.64" size="1.27" layer="95"/></segment>
</net>
<net name="GW_LORA_DIO0_D10" class="0">
<segment><pinref part="U_XIAO_R" gate="G$1" pin="D10_GPIO10_DIO0"/>
<wire x1="71.12" y1="167.64" x2="63.5" y2="167.64" width="0.1524" layer="91"/>
<label x="63.5" y="167.64" size="1.27" layer="95"/></segment>
<segment><pinref part="U_GW_LORA_J2" gate="G$1" pin="DIO0"/>
<wire x1="218.44" y1="165.1" x2="210.82" y2="165.1" width="0.1524" layer="91"/>
<label x="210.82" y="165.1" size="1.27" layer="95"/></segment>
</net>
</nets></sheet></sheets></schematic></drawing></eagle>