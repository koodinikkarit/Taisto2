import { withListOrder } from "./ListOrder";
import React from 'react';

class SelectPortConnection extends React.Component {
	render() {
		if (this.props.matrix) {
			if (this.props.matrix.conPorts && !this.props.selectedConPort &&
				this.props.matrix.conPorts.length > 0 && this.props.onConPortChanged) {
				this.props.onConPortChanged(this.props.sort("outputs", this.props.matrix.conPorts)[0].id);
			}
			if (this.props.matrix.cpuPorts && !this.props.selectedCpuPort &&
				this.props.matrix.cpuPorts.length > 0 && this.props.onCpuPortChanged) {
				this.props.onCpuPortChanged(this.props.sort("inputs", this.props.matrix.cpuPorts)[0].id);
			}
		}

		return(
			<div className="row">
				<div className="col">
					<h5>Con port</h5>
					<select className="form-control" value={this.props.selectedConPort}
						onChange={e => {
							if (this.props.onConPortChanged) this.props.onConPortChanged(e.target.value);
						}}>
						{this.props.matrix && this.props.matrix.conPorts ?
						this.props.sort("outputs", this.props.matrix.conPorts).map(conPort => (
							<option key={conPort.id} value={conPort.id}>{conPort.slug ? conPort.slug : conPort.portNum}</option>
						)) : ""}
					</select>
				</div>
				<div className="col">
					<h5>Cpu port</h5>
					<select className="form-control" value={this.props.selectedCpuPort}
						onChange={e => {
							if (this.props.onCpuPortChanged) this.props.onCpuPortChanged(e.target.value);
						}}>
						{this.props.matrix && this.props.matrix.cpuPorts ?
						this.props.sort("inputs", this.props.matrix.cpuPorts).map(cpuPort => (
							<option key={cpuPort.id} value={cpuPort.id}>{cpuPort.slug ? cpuPort.slug : cpuPort.portNum}</option>
						)) : ""}
					</select>
				</div>
			</div>
		)
	}
}

export default withListOrder(SelectPortConnection);
