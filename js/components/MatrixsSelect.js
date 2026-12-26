import { withListOrder } from "./ListOrder";
import React from 'react';
import { graphql } from '@apollo/client/react/hoc';
import gql from 'graphql-tag';

class MatrixsSelect extends React.Component {
	render() {
		if (this.props.matrixs && !this.props.selectedMatrix &&
			this.props.matrixs.length > 0 && this.props.onIdChanged) {
				this.props.onIdChanged(this.props.sort("matrices", this.props.matrixs)[0].id);
		}

		return (
			<select className="form-control" value={this.props.selectedMatrix || ""}
				onChange={e => {
					if (this.props.onIdChanged) this.props.onIdChanged(e.target.value)
				}}>
				{!this.props.selectedMatrix ? <option></option> : ""}
				{this.props.matrixs ? this.props.sort("matrices", this.props.matrixs).map(matrix => (
					<option key={matrix.id} value={matrix.id}>{matrix.slug}</option>
				)) : ""}
			</select>
		)
	}
}

export default graphql(gql`
query {
	matrixs {
		id,
		slug
	}
}
`, {
	props: ({ ownProps, data: { matrixs } }) => ({
		matrixs
	})
})(withListOrder(MatrixsSelect));
