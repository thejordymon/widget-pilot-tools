export const normalizeStatement = async (rawText) => {
  const response = await fetch('/api/pas-normalize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ rawText }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.details || error.error || 'Failed to normalize statement');
  }

  return response.json();
};
