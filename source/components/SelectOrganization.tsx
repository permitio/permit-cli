import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import SelectInput from 'ink-select-input';
import Spinner from '#src/components/Spinner.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import { useOrganisationApi } from '#src/hooks/useOrganisationApi.js';
import type { OrganizationReadWithAPIKey } from '#src/hooks/useOrganisationApi.js';

interface SelectOrganizationProps {
  accessToken?: string | undefined;
  cookie?: string | null | undefined;
  onComplete: (organization: ActiveState) => void;
  workspace?: string | undefined;
  onError: (error: string) => void;
}

const SelectOrganization: React.FC<SelectOrganizationProps> = ({
  accessToken,
  cookie,
  onComplete,
  workspace,
  onError,
}) => {
  const [orgs, setOrgs] = useState<ActiveState[] | null>(null);
  const [loading, setLoading] = useState(true);

  const { getOrgs } = useOrganisationApi();

  const handleSelectOrganization = (organization: object) => {
    const selectedOrg = organization as ActiveState;
    onComplete({ label: selectedOrg.label, value: selectedOrg.value });
  };

  useEffect(() => {
    const fetchOrgs = async () => {
      const { data: fetchedOrgs, error } = await getOrgs(accessToken, cookie);
      if (error || !fetchedOrgs) {
        onError(
          `Failed to load organizations. Reason: ${error}. Please check your network connection or credentials and try again.`,
        );
        return;
      }

      if (workspace) {
        const userSpecifiedOrganization: OrganizationReadWithAPIKey | undefined = fetchedOrgs.find(
          (org: OrganizationReadWithAPIKey) => org.name === workspace,
        );
        if (userSpecifiedOrganization) {
          onComplete({
            label: userSpecifiedOrganization.name,
            value: userSpecifiedOrganization.id,
          });
          return;
        }
        onError(
          `Organization "${workspace}" not found. Please ensure the name is correct and try again.`,
        );
        return;
      }

      if (fetchedOrgs.length === 0) {
        onError('NO_ORGANIZATIONS');
        return;
      }

      if (fetchedOrgs.length === 1 && fetchedOrgs[0]) {
        onComplete({
          label: fetchedOrgs[0].name,
          value: fetchedOrgs[0].id,
        });
      } else {
        setOrgs(
          fetchedOrgs.map((org: OrganizationReadWithAPIKey) => ({
            label: org.name,
            value: org.id,
          })),
        );
        setLoading(false);
      }
    };

    fetchOrgs();
    setLoading(false);
  }, [accessToken, cookie, getOrgs, onComplete, onError, workspace]);

  return (
    <>
      {loading && (
        <Text>
          <Spinner type="dots" /> Loading Organizations...
        </Text>
      )}

      {!loading && orgs && (
        <>
          <Text>Select an organization</Text>
          <SelectInput items={orgs} onSelect={handleSelectOrganization} />
        </>
      )}
    </>
  );
};

export default SelectOrganization;
