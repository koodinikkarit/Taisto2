import { ListWeights, withListOrder } from "./ListOrder";
import React from 'react';
import { graphql } from '@apollo/client/react/hoc';
import { compose } from 'redux';
import gql from 'graphql-tag';
import { I18nContext } from "../i18n";

import Icon from "./Icon";

class DefaultStatesList extends React.Component {
	static contextType = I18nContext;

	constructor(props) {
		super(props);
		this.state = { cooldowns: {} };
		this.cooldowns = {};
		this.cooldownTimers = [];
	}

	componentWillUnmount() {
		this.cooldownTimers.forEach(clearTimeout);
	}

	execute(defaultState) {
		if (this.cooldowns[defaultState.id]) return;
		this.cooldowns = { ...this.cooldowns, [defaultState.id]: true };
		this.setState({ cooldowns: this.cooldowns });
		this.cooldownTimers.push(setTimeout(() => {
			const nextCooldowns = { ...this.cooldowns };
			delete nextCooldowns[defaultState.id];
			this.cooldowns = nextCooldowns;
			this.setState({ cooldowns: nextCooldowns });
		}, 2000));
		this.props.executeDefaultState({ id: defaultState.id });
	}

	render() {
		const { t } = this.context;
		const { defaultStates, loading, error } = this.props;
		return (
			<main className="taisto-runner-page">
				<header className="jumbotron">
					<h1>{t("defaults")}</h1>
					<p>{t("defaultsIntro")}</p>
				</header>
				{loading && <p role="status">{t("refreshing")}</p>}
				{error && <div role="alert" className="alert alert-danger">{t("requestFailed")}</div>}
				{!loading && !error && !defaultStates?.length && <div className="taisto-runner-empty">{t("noDefaults")}</div>}
				<ListWeights list="defaults" items={defaultStates} />
				{!!defaultStates?.length && <ul className="list-group">
					{this.props.sort("defaults", defaultStates).map(defaultState => (
						<li className="list-group-item taisto-default-state-item" key={defaultState.id}>
							<span className="taisto-tile-icon"><Icon name="layers" size={23} /></span>
							<div className="taisto-default-state-name">
								{defaultState.slug}
								{defaultState.matrix?.slug && <small>{defaultState.matrix.slug}</small>}
							</div>
							<button className="btn btn-primary" disabled={Boolean(this.state.cooldowns[defaultState.id])}
								onClick={() => this.execute(defaultState)}>
								<Icon name="play" size={15} />
								{this.state.cooldowns[defaultState.id] ? t("wait") : t("execute")}
							</button>
						</li>
					))}
				</ul>}
			</main>
		);
	}
}

export default compose(
	graphql(gql`
	query defaultStates {
		defaultStates {
			id
			slug
			matrix { id slug }
		}
	}`, {
		props: ({ data: { defaultStates, loading, error }}) => ({
			defaultStates, loading, error
		})
	}),
	graphql(gql`
	mutation ($id: String!) {
		executeDefaultState(id: $id)
	}`, {
		props: ({ ownProps, mutate }) => {
			return {
				executeDefaultState({ id }) {
					return mutate({
						variables: {
							id
						}
					})
				}
			}
		}
	})
)(withListOrder(DefaultStatesList));
