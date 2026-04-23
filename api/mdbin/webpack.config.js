// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import path from 'path'
// import WebpackObfuscator from 'webpack-obfuscator'
import webpack from 'webpack'

const __dirname = path.resolve()

// NOTE: Import this in local configuration files and
//       use spread operator to effectively copy it!
//       Define env replacements where necessary!
export default {
  mode: 'production', // Enables optimizations like minification

  // Entry point of the application
  entry: './main.js',

  // Output configuration - CommonJS output (default for target: 'node' when module: true is not set)
  output: {
    path:      path.resolve(__dirname, 'dist'),
    filename: 'bundle.cjs'
  },

  // Target environment
  target: 'node', // Change to 'web' if targeting browsers

  // Externalize all node_modules (native modules can't be bundled, and this simplifies dependency management)
  // Exclude Node.js built-in modules (http, fs, path, etc.) - they're part of Node.js and should be available
  externals: function({ request }, callback) {
    // Node.js built-in modules - don't externalize these
    const builtins = ['http', 'https', 'fs', 'path', 'crypto', 'util', 'stream', 'events', 'url', 'querystring', 'os', 'net', 'dns', 'zlib', 'buffer', 'process', 'child_process', 'cluster', 'dgram', 'readline', 'repl', 'tls', 'tty', 'vm', 'worker_threads'];
    if (builtins.includes(request)) {
      return callback(); // Don't externalize built-ins
    }
    // Externalize everything else that looks like an npm package (not relative paths)
    if (/^[^./]|^\.[^./]|^\.\.[^/]/.test(request)) {
      return callback(null, 'commonjs ' + request);
    }
    callback(); // Bundle relative paths
  },

  // Plugins
  plugins: [
    // Obfuscate the bundled code (DISABLED for debugging)
    // new WebpackObfuscator({
    //   rotateStringArray: true,
    //   stringArrayEncoding: ['base64'],
    //   stringArrayThreshold: 0.75,
    //   debugProtection: true,
    //   disableConsoleOutput: true,
    //   controlFlowFlattening: true,
    //   controlFlowFlatteningThreshold: 0.75, // 75% chance to control flow flattening
    //   deadCodeInjection: true,
    //   deadCodeInjectionThreshold: 0.4, // 40% of eligible code can be replaced with dead code
    //   deadCodeInjectionInterval: 0.3   // 30% chance to inject dead code at eligible points
    // }, []),
    // ignore node-pre-gyp optional deps
    new webpack.IgnorePlugin({ resourceRegExp: /^aws-sdk$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^nock$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^mock-aws-s3$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^node-gyp$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^npm$/ }),
    // ignore mongodb optional deps
    new webpack.IgnorePlugin({ resourceRegExp: /^kerberos$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^@mongodb-js\/zstd$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^@aws-sdk\/credential-providers$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^snappy$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^aws4$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^mongodb-client-encryption$/ }),
    // Ignore optional dependencies that cause warnings
    new webpack.IgnorePlugin({ resourceRegExp: /^supports-color$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^bufferutil$/ }),
    new webpack.IgnorePlugin({ resourceRegExp: /^utf-8-validate$/ })
  ],

  // Module rules
  module: {
    rules: [
      // Babel loader for JavaScript files
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: ['@babel/preset-env']
          }
        }
      },
      // Ignore HTML files from node-pre-gyp (Electron-specific, not needed for Node.js)
      {
        test: /\.html$/,
        include: /node_modules[\\\/]@mapbox[\\\/]node-pre-gyp/,
        use: 'null-loader'
      },
      // CSS loader (if applicable)
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader']
      },
      // File loader for assets (if applicable)
      {
        test: /\.(png|jpg|gif|svg|eot|ttf|woff|woff2)$/,
        use: [
          {
            loader: 'file-loader',
            options: {
              name: '[name].[ext]',
              outputPath: 'assets/'
            }
          }
        ]
      }
    ]
  },

  // Resolve extensions
  resolve: {
    extensions: ['.js', '.json'],
    modules: [
      'node_modules', // Default: current dir's node_modules
      path.resolve(__dirname, '../_ps_modules_/node_modules') // Also check ps_modules
    ]
  },

  // Optimization settings
  optimization: {
    minimize: true // Enables code minimization
  },

  // Source maps
  devtool: false // Alternative: 'source-map'; Generates source maps for debugging
}