// Domain: colour of a service.
// This is the ONLY place in the codebase that decides red vs green.
//
// A service is red if it has at least one incident whose status is not
// resolved, green otherwise.
//
// @param incidents - array of incident documents (or plain objects)
//   each exposing a `status` field
// @returns 'red' | 'green'
function serviceHealth(incidents = []) {
  const openIncident = incidents.some(
    (incident) => incident && incident.status !== 'resolved'
  );
  return openIncident ? 'red' : 'green';
}

module.exports = { serviceHealth };
