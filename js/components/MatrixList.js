import { ListWeights, withListOrder } from "./ListOrder";
import React from 'react';
import { connect } from 'react-redux'
import { graphql } from '@apollo/client/react/hoc';
import { compose } from 'redux';
import gql from 'graphql-tag';

import { Link } from "react-router-dom";
import Icon from "./Icon";
import Settings from "../containers/Settings";
import ConnectingMatrix from "./ConnectingMatrix";
import MatrixConnectionStatus from "./MatrixConnectionStatus";
import { I18nContext } from "../i18n";

class MatrixList extends React.Component {
	static contextType = I18nContext;
	constructor(props) {
		super(props);
		this.state = {
			connectingNewMatrix: false
		};
	}

	render() {
		const { t } = this.context;
		return (
			<Settings active="matriisit">
				<header className="taisto-settings-heading">
					<h1>{t("matrices")}</h1>
					<button className="btn btn-primary" onClick={() => this.setState({ connectingNewMatrix: true })}>
						<Icon name="plus" size={18} />{t("connectMatrix")}
					</button>
				</header>
				{this.state.connectingNewMatrix &&
					<div className="card card-body mb-3">
						<ConnectingMatrix onMatrixCreated={() => this.setState({ connectingNewMatrix: false })} />
					</div>
				}
				{this.props.matrixs?.length === 0 && <div className="taisto-runner-empty">{t("noMatrices")}</div>}
				<ListWeights list="matrices" items={this.props.matrixs} />
				{!!this.props.matrixs?.length && <ul className="list-group">
					{this.props.sort("matrices", this.props.matrixs).map(matrix => (
						<li key={matrix.id} className="list-group-item taisto-matrix-row">
							<Link to={`/settings/matriisi/${encodeURIComponent(matrix.slug)}`}>
								<span className="taisto-tile-icon"><Icon name="matrix" size={22} /></span>
								{matrix.slug}
							</Link>
							<MatrixConnectionStatus t={t} code={this.props.connectionStates?.get(String(matrix.id))} />
							<button className="btn btn-outline-danger" onClick={() => this.props.removeMatrix({ id: matrix.id })}
								aria-label={`${t("remove")} ${matrix.slug}`}>{t("remove")}</button>
						</li>
					))}
				</ul>}
			</Settings>
		)
	}
}

export default compose(
	graphql(gql`
	query matrixs {
		matrixs {
			id
			slug
		}
	}
	`, {
		props: ({ ownProps, data: { matrixs } }) => ({
			matrixs
		})
	}),
	graphql(gql`
    mutation removeMatrix($id: String!) {
        removeMatrix(id: $id)
    }`, {
		props: ({ownProps, mutate}) => ({
			removeMatrix({id}) {
				return mutate({
					variables: {
						id
					},
					updateQueries: {
						matrixs: (prev, { mutationResult }) => {
							return Object.assign({}, prev, {
								matrixs: prev.matrixs.filter(p => p.id !== id)
							});
						} 
					}
				})
			}
		})
	}),
	connect(
		state => {
			return {
				connectionStates: state.matrix ? state.matrix.connectionStates : null
			}
		}
	)
)(withListOrder(MatrixList));
