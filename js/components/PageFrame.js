import React from 'react';

export default class extends React.Component {
    render() {

        var styles = {
            dropdown: {
                position: "relative"
            }
        };

        return (
            <html>
                <head>
					<meta charSet="utf-8" />
                    <title>{this.props.title}</title>
                    <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
                    <link rel="stylesheet" href="https://maxcdn.bootstrapcdn.com/bootstrap/4.0.0-alpha.6/css/bootstrap.min.css"
                        crossOrigin="anonymous" integrity="sha384-rwoIResjU2yc3z8GV/NPeZWAv56rSmLldC3R/AZzGRnGxQQKnKkoFVhFQhNUwEyJ" />
					<link rel="stylesheet" href="/static/theme-fonts.css?v=1" />
					<link rel="stylesheet" href="/static/theme.css?v=3" />
                </head>
                <body style={{ paddingTop: "72px" }}>
                    <div className="container-fluid taisto-app" id="root" dangerouslySetInnerHTML={{__html: this.props.content}}></div>
                    <script dangerouslySetInnerHTML={{
                        __html: `window.__APOLLO_STATE__=${JSON.stringify(this.props.state)};`,
                    }} />                  
                    <script src="/socket.io/socket.io.js"></script>
                    <script src="/js/app.js"></script>
                </body>
            </html>
        )
    }
}

//<script src="/socket.io/socket.io.js"></script>

                    // {this.props.dev ? <script src="/webpack-dev-server.js"></script> : ""}
