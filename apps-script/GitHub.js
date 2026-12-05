// Thin GitHub REST client. Paths are relative to /repos/{GITHUB_REPO}.

function ghRequest(method, path, body) {
  var token = cfgRequire('GITHUB_TOKEN');
  var url = 'https://api.github.com/repos/' + cfgRequire('GITHUB_REPO') + path;
  var options = {
    method: method,
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  };
  if (body !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(body);
  }
  var res = UrlFetchApp.fetch(url, options);
  var status = res.getResponseCode();
  var text = res.getContentText();
  if (status < 200 || status >= 300) {
    var excerpt = String(text).split(token).join('***').slice(0, 200);
    var err = new Error('GitHub ' + method + ' ' + path + ' → ' + status + ': ' + excerpt);
    err.status = status;
    throw err;
  }
  var data = null;
  if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
  return { status: status, data: data };
}

function ghEncodePath(path) {
  return String(path).split('/').map(encodeURIComponent).join('/');
}

// Returns { text, sha } or null when the file does not exist.
function ghGetFile(path) {
  var res;
  try {
    res = ghRequest('get', '/contents/' + ghEncodePath(path));
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
  var bytes = Utilities.base64Decode(String(res.data.content).replace(/\s/g, ''));
  return { text: Utilities.newBlob(bytes).getDataAsString(), sha: res.data.sha };
}

// sha is the current blob sha, or falsy when creating the file.
function ghPutFile(path, text, sha, message) {
  var body = {
    message: message,
    content: Utilities.base64Encode(Utilities.newBlob(text).getBytes()),
  };
  if (sha) body.sha = sha;
  return ghRequest('put', '/contents/' + ghEncodePath(path), body);
}

function ghDispatchGallery(uploads) {
  return ghRequest('post', '/dispatches', {
    event_type: 'gallery-upload',
    client_payload: { uploads: uploads },
  });
}
