import { ListWeights, useListOrder } from "./ListOrder";
import React from 'react';
import { bindActionCreators } from 'redux'
import { connect } from 'react-redux'
import { graphql } from '@apollo/client/react/hoc';
import { compose } from 'redux';
import gql from 'graphql-tag';

import MatrixTable from "./MatrixTable";
import MatrixBoard from "./MatrixBoard";

import * as actions from "../actions/Promode";
import { useAuth } from "./ProtectedApp";
import { useI18n } from "../i18n";
import { Link } from "react-router-dom";
import Icon from "./Icon";


function Promode(props) {
	const { t } = useI18n();
	const auth = useAuth();
	const { sort } = useListOrder();
	const matrices = sort("matrices", props.matrixs);
	const { slug, mode = "matriisi" } = props.match.params;
	const selectedMatrix = slug ? matrices.find(matrix => matrix.slug === slug) : matrices[0];
	const canManageSettings = !auth.required || auth.role === "admin";
	const matrixPath = name => `/promode/${encodeURIComponent(name)}`;
	const Controls = mode === "valikko" ? MatrixBoard : MatrixTable;

	return (
		<main className="taisto-promode">
			<header className="jumbotron">
				<h1>Promode</h1>
				<p>{t("proIntro")}</p>
			</header>
			{props.loading ? <p role="status">{t("refreshing")}</p> : props.error ?
				<div className="alert alert-danger" role="alert">{t("requestFailed")}</div> :
				!selectedMatrix ? <div className="taisto-runner-empty">
					<p>{t("noMatrices")}</p>
					{canManageSettings && <Link className="btn btn-primary" to="/settings/matriisit">{t("settings")}</Link>}
				</div> : (
				<section className="taisto-runner-card">
					<div className="taisto-matrix-toolbar">
						<nav aria-label="Promode">
							{[["matriisi", "matrix"], ["valikko", "quickSelect"]].map(([route, label]) =>
								<Link key={route} to={`${matrixPath(selectedMatrix.slug)}/${route}`}
									aria-current={mode === route ? "page" : undefined}>{t(label)}</Link>
							)}
						</nav>
						<select aria-label={t("matrix")} className="form-control" value={selectedMatrix.slug}
							onChange={event => props.history.push(`${matrixPath(event.target.value)}/matriisi`)}>
							{matrices.map(matrix => <option key={matrix.id} value={matrix.slug}>{matrix.slug}</option>)}
						</select>
						<button className="btn btn-secondary" onClick={() => props.requestAllStates(selectedMatrix.id)}>
							<Icon name="refresh" size={17} />{t("refreshState")}
						</button>
					</div>
					<ListWeights list="matrices" items={matrices} />
					{mode === "valikko" && <>
						<ListWeights list="outputs" items={selectedMatrix.conPorts} />
						<ListWeights list="inputs" items={selectedMatrix.cpuPorts} />
					</>}
					<Controls key={selectedMatrix.id}
						conPorts={mode === "valikko" ? sort("outputs", selectedMatrix.conPorts) : selectedMatrix.conPorts}
						cpuPorts={mode === "valikko" ? sort("inputs", selectedMatrix.cpuPorts) : selectedMatrix.cpuPorts}
						videoConnections={props.videoConnections} kwmConnections={props.kwmConnections}
						onNewVideoConnection={props.setVideoConnection} onNewKwmConnection={props.setKwmConnection}
						onTurnOffVideoConnection={props.turnOffVideoConnection} onTurnOffKwmConnection={props.turnOffKwmConnection} />
				</section>
			)}
		</main>
	);
}

export default compose(
	graphql(gql`
	query {
    	matrixs {
    	    id
    	    slug
    	    conPorts {
    	        id
    	        slug
    	        portNum
    	    }
        	cpuPorts {
            	id
            	slug
            	portNum
        	}
    	}
	}`, {
        props: ({ data: { matrixs, loading, error }}) => ({
            matrixs, loading, error
       })
	}),
	connect(
    store => {
        return {
            videoConnections: store.matrix && store.matrix.videoConnections ? store.matrix.videoConnections.toJS() : { },
            kwmConnections: store.matrix && store.matrix.kwmConnections ? store.matrix.kwmConnections.toJS() : { }
        }
    },
    dispatch => bindActionCreators(actions, dispatch))
)(Promode);
