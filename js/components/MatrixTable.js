import React from 'react';
import { I18nContext } from "../i18n";

const baseCell = { border: "1px solid var(--taisto-border)", minWidth: "88px", height: "48px", textAlign: "center" };

export default class MatrixTable extends React.Component {
    static contextType = I18nContext;

    render() {
        const { t } = this.context;
        const { conPorts, cpuPorts } = this.props;
        if (!conPorts || !cpuPorts) return <p>Matriisin portteja ei voitu ladata.</p>;
        return <div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "16px", flexWrap: "wrap", marginBottom: "14px", color: "var(--taisto-muted)", fontSize: "13px" }}>
                <span>{t("matrixHint")}</span>
            </div>
            <div style={{ overflowX: "auto", border: "1px solid var(--taisto-border)", borderRadius: "var(--taisto-radius)" }}>
                <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: "560px" }}>
                    <thead><tr>
                        <th style={{ ...baseCell, position: "sticky", left: 0, zIndex: 1, background: "var(--taisto-subtle)", color: "var(--taisto-text)", textAlign: "left", padding: "0 12px" }}>{t("matrixAxes")}</th>
                        {cpuPorts.map(cpu => <th key={cpu.id} style={{ ...baseCell, background: "var(--taisto-subtle)", color: "var(--taisto-text)", padding: "6px" }}><small>{cpu.portNum}.</small><br />{cpu.slug}</th>)}
                    </tr></thead>
                    <tbody>{conPorts.map(con => <tr key={con.id}>
                        <th style={{ ...baseCell, position: "sticky", left: 0, zIndex: 1, background: "var(--taisto-background)", color: "var(--taisto-text)", textAlign: "left", padding: "0 12px" }}><small>{con.portNum}.</small> {con.slug}</th>
                        {cpuPorts.map(cpu => {
                            const video = this.props.videoConnections && this.props.videoConnections[con.id] === cpu.id;
                            const kwm = this.props.kwmConnections && this.props.kwmConnections[cpu.id] === con.id;
                            const signal = video && kwm ? "both" : video ? "video" : kwm ? "kvm" : "";
                            const left = () => video ? this.props.onTurnOffVideoConnection && this.props.onTurnOffVideoConnection(con.id) : this.props.onNewVideoConnection && this.props.onNewVideoConnection(con.id, cpu.id);
                            const right = () => kwm ? this.props.onTurnOffKwmConnection && this.props.onTurnOffKwmConnection(cpu.id) : this.props.onNewKwmConnection && this.props.onNewKwmConnection(con.id, cpu.id);
                            return <td key={cpu.id} title={`${cpu.portNum}. ${cpu.slug} → ${con.portNum}. ${con.slug}`}
                                onClick={left} onContextMenu={e => { e.preventDefault(); right(); }}
                                className="taisto-crosspoint" data-signal={signal} style={baseCell}>
                                {signal === "both" ? "Video + KVM" : video ? "Video" : kwm ? "KVM" : null}
                            </td>;
                        })}
                    </tr>)}</tbody>
                </table>
            </div>
        </div>;
    }
}
