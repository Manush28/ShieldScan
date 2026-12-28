// Separate protocols: never fall back to legacy parsing for a browser-v0 reply.
function hasExactFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every(field => Object.hasOwn(value, field));
}

function validCodes(values, allowed) {
  return Array.isArray(values) && values.length <= allowed.length
    && new Set(values).size === values.length
    && Array.from(values).every(code => allowed.includes(code));
}

// null means invalid. A valid UNKNOWN is a distinct, informative reply.
function validateBrowserReply(data, expectedId) {
  if (!hasExactFields(data, ['schema', 'requestId', 'verdict', 'action', 'reasons', 'missing'])
      || data.schema !== 'browser-v0' || typeof expectedId !== 'string'
      || !expectedId.trim() || data.requestId !== expectedId) return null;

  const { verdict, action, reasons, missing } = data;
  const actions = { LOW_RISK: 'ALLOW', REVIEW: 'WARN', HIGH_RISK: 'INTERRUPT', UNKNOWN: 'INFORM' };
  if (typeof verdict !== 'string' || !Object.hasOwn(actions, verdict) || actions[verdict] !== action
      || !validCodes(reasons, ['CHECK_DESTINATION', 'DOMAIN_MISMATCH'])
      || !validCodes(missing, ['HOST_CHECK', 'FORM_CHECK'])) return null;
  if ((verdict === 'UNKNOWN') !== (missing.length > 0)) return null;
  if (verdict === 'LOW_RISK' && reasons.length) return null;
  if ((verdict === 'REVIEW' || verdict === 'HIGH_RISK') && !reasons.length) return null;
  return { schema: 'browser-v0', requestId: expectedId, verdict, action,
    reasons: [...reasons], missing: [...missing] };
}

// FastAPI has two early returns and a scored response. Only return a display
// verdict: the legacy protocol cannot authorize a browser-v0 interruption.
function legacyVerdict(data, origin) {
  const fields = ['url', 'label', 'score', 'confidence', 'reasons'];
  const scored = hasExactFields(data, [...fields, 'features', 'explanation']);
  if (!scored && !hasExactFields(data, fields)) return 'UNKNOWN';
  const { url, label, score, confidence, reasons } = data;
  if (url !== origin || !Number.isFinite(score) || score < 0 || score > 1
      || typeof confidence !== 'string' || !/^\d{1,3}(\.\d{1,2})?%$/.test(confidence)
      || Number(confidence.slice(0, -1)) > 100 || !Array.isArray(reasons)
      || !reasons.every(reason => typeof reason === 'string' && reason.trim())) return 'UNKNOWN';
  if (scored) {
    if (!data.features || typeof data.features !== 'object' || Array.isArray(data.features)
        || typeof data.explanation !== 'string') return 'UNKNOWN';
  } else if (confidence !== '100%' || !reasons.length ||
      !((label === 'SAFE' && score === 0) || (label === 'MALICIOUS' && score === 1))) {
    return 'UNKNOWN';
  }
  switch (label) {
    case 'SAFE': return 'LOW_RISK';
    case 'SUSPICIOUS': return 'REVIEW';
    case 'MALICIOUS': return 'HIGH_RISK';
    default: return 'UNKNOWN';
  }
}
