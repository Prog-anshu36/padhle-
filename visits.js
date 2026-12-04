(() => {
  const key = 'syncstudy_visit';
  try {
    if (sessionStorage.getItem(key) === 'sent') return;
    const id = sessionStorage.getItem(key) || crypto.randomUUID();
    sessionStorage.setItem(key, id);
    fetch('https://slhvasqavbemxdpcuuob.supabase.co/rest/v1/syncstudy_visits', {
      method: 'POST',
      headers: {
        apikey: 'sb_publishable_fyAkugHw7yEyUaKmZs_jJA_a3G2s7cm',
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ id }),
      keepalive: true
    }).then(response => {
      if (response.ok || response.status === 409) sessionStorage.setItem(key, 'sent');
    }).catch(() => {});
  } catch {
    // Site features remain available if browser storage is disabled.
  }
})();
