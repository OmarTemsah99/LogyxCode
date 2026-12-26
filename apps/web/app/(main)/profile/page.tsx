'use client';

import * as React from 'react';
import { useSession } from '@/lib/auth-client';
import { useQuery, useMutation } from '@apollo/client/react';
import { graphql } from '@/src/gql';
import {
  Key,
  Trash2,
  Copy,
  Check,
  Clock,
  User as UserIcon,
  Mail,
  ShieldCheck,
  Loader2,
  Camera,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

import { AvatarPickerDialog } from '@/components/mascot/AvatarPickerDialog';
import {
  findMascotPresetByUri,
  resolveUserAvatar,
} from '@/lib/mascot-avatars';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

// GraphQL Operations
const LIST_API_KEYS = graphql(`
  query ListApiKeys {
    apiKeys {
      id
      name
      prefix
      lastUsedAt
      createdAt
      expiresAt
    }
  }
`);

const CREATE_API_KEY = graphql(`
  mutation CreateApiKey($input: CreateApiKeyInput!) {
    createApiKey(input: $input) {
      id
      name
      key
    }
  }
`);

const REVOKE_API_KEY = graphql(`
  mutation RevokeApiKey($id: String!) {
    revokeApiKey(id: $id)
  }
`);
export default function ProfilePage() {
  const { data: session, isPending: sessionLoading } = useSession();

  const [newKeyName, setNewKeyName] = React.useState('');
  const [newKeyReadOnly, setNewKeyReadOnly] = React.useState(false);
  const [generatedKey, setGeneratedKey] = React.useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [keyToRevoke, setKeyToRevoke] = React.useState<{
    id: string;
    name: string;
    prefix: string;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [optimisticAvatar, setOptimisticAvatar] = React.useState<string | null>(
    null,
  );
  const [avatarPickerOpen, setAvatarPickerOpen] = React.useState(false);

  const handleAvatarClick = () => {
    setAvatarPickerOpen(true);
  };

  const currentAvatar = resolveUserAvatar(
    optimisticAvatar || session?.user?.image,
    session?.user?.id || session?.user?.email || session?.user?.name,
  );
  const activeMascotPreset = findMascotPresetByUri(currentAvatar);

  const {
    data: keysData,
    loading: keysLoading,
    refetch,
  } = useQuery(LIST_API_KEYS);

  const [createKey, { loading: creatingKey }] = useMutation(CREATE_API_KEY, {
    onCompleted: (data) => {
      setGeneratedKey(data.createApiKey.key);
      setIsDialogOpen(true);
      setNewKeyName('');
      setNewKeyReadOnly(false);
      refetch();
      toast.success('API Key generated successfully');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to create API key');
    },
  });

  const [revokeKey, { loading: revokingKey }] = useMutation(REVOKE_API_KEY, {
    onCompleted: () => {
      setKeyToRevoke(null);
      toast.success('API key revoked successfully');
      refetch();
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to revoke API key');
    },
  });

  const handleCreateKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    createKey({
      variables: {
        input: { name: newKeyName, readOnly: newKeyReadOnly },
      },
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  if (sessionLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2
          className="h-8 w-8 animate-spin text-primary"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Authentication Required</CardTitle>
            <CardDescription>
              Please sign in to view your profile.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container max-w-5xl mx-auto py-10 px-4 space-y-10 mt-14">
      {/* User Info Section */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row items-center gap-6 p-6 rounded-2xl bg-card border border-primary/10 shadow-xl backdrop-blur-md">
          <div className="relative group">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Change profile avatar"
                  className="relative cursor-pointer overflow-hidden rounded-2xl ring-4 ring-primary/20 transition-all hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  onClick={handleAvatarClick}
                >
                  <Avatar className="h-32 w-32 rounded-2xl transition-transform duration-300 group-hover:scale-110">
                    <AvatarImage src={currentAvatar || ''} />
                    <AvatarFallback className="text-3xl font-bold bg-primary/10 text-primary">
                      {session.user.name?.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="absolute inset-0 flex items-center justify-center bg-scrim opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="h-8 w-8 text-porcelain" aria-hidden="true" />
                  </div>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Pick a Logy mascot or upload custom photo</p>
              </TooltipContent>
            </Tooltip>
          </div>

          <div className="flex-1 space-y-2 text-center md:text-left">
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              {session.user.name}
            </h2>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <Badge
                variant="secondary"
                className="bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              >
                {session.user.email}
              </Badge>
              {activeMascotPreset && (
                <Badge
                  variant="outline"
                  className="gap-1.5 border-primary/30 bg-primary/10 text-primary font-mono text-xs"
                >
                  <Sparkles className="h-3 w-3" />
                  {activeMascotPreset.name} · {activeMascotPreset.tagline}
                </Badge>
              )}
              {session.user.emailVerified ? (
                <Badge className="bg-green-500/10 text-green-500 border-green-500/20">
                  <ShieldCheck className="h-3 w-3 mr-1" /> Verified
                </Badge>
              ) : (
                <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
                  Pending Verification
                </Badge>
              )}
            </div>
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => setAvatarPickerOpen(true)}
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Customize Mascot / Photo
              </Button>
            </div>
          </div>
        </div>

        <AvatarPickerDialog
          open={avatarPickerOpen}
          onOpenChange={setAvatarPickerOpen}
          currentAvatar={currentAvatar}
          userSeed={
            session.user.id || session.user.email || session.user.name
          }
          userName={session.user.name}
          onAvatarUpdated={(newAvatar) => setOptimisticAvatar(newAvatar)}
        />

        <Card className="overflow-hidden border-primary/10 bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-xl">Personal Information</CardTitle>
            <CardDescription>
              Your account details and security status.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <UserIcon className="h-3 w-3" /> Full Name
              </Label>
              <p className="font-medium">{session.user.name}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Mail className="h-3 w-3" /> Email Address
              </Label>
              <p className="font-medium truncate">{session.user.email}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> Verification Status
              </Label>
              <div>
                {session.user.emailVerified ? (
                  <Badge
                    variant="outline"
                    className="bg-green-500/10 text-green-500 border-green-500/20"
                  >
                    Verified
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20"
                  >
                    Pending
                  </Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* API Keys Section */}
      <section className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Key className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight">
                MCP API Keys
              </h2>
              <p className="text-sm text-muted-foreground">
                Manage keys for your LogyxCode MCP server.
              </p>
            </div>
          </div>
        </div>

        <Card className="border-primary/10 bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Generate New Key</CardTitle>
            <CardDescription>
              Create a secure key to authenticate your MCP server tool calls.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateKey}
              className="space-y-4 max-w-lg"
            >
              <div className="flex gap-4 items-end">
                <div className="grid w-full items-center gap-1.5">
                  <Label htmlFor="key-name">Key Name</Label>
                  <Input
                    id="key-name"
                    placeholder="e.g. Claude Code Desktop"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={creatingKey || !newKeyName.trim()}
                >
                  {creatingKey ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span className="sr-only">Generating...</span>
                    </>
                  ) : (
                    'Generate'
                  )}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="profile-api-key-readonly"
                  checked={newKeyReadOnly}
                  onCheckedChange={(checked) =>
                    setNewKeyReadOnly(checked === true)
                  }
                />
                <Label
                  htmlFor="profile-api-key-readonly"
                  className="text-xs font-normal text-muted-foreground cursor-pointer select-none"
                >
                  Read-Only Key (Safe Mode for AI Agents — blocks all mutations)
                </Label>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="border-primary/10 bg-card/50 backdrop-blur-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-primary/5">
                <TableHead>Name</TableHead>
                <TableHead>Key Prefix</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last Used</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keysLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" aria-hidden="true" />
                  </TableCell>
                </TableRow>
              ) : (keysData?.apiKeys.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No API keys found. Generate one above.
                  </TableCell>
                </TableRow>
              ) : (
                keysData?.apiKeys.map((key) => (
                  <TableRow
                    key={key.id}
                    className="hover:bg-primary/5 border-primary/5"
                  >
                    <TableCell className="font-medium">{key.name}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <code className="px-1.5 py-0.5 rounded bg-muted text-xs font-mono">
                          {key.prefix}...
                        </code>
                        {key.prefix.startsWith('lyx_live_ro_') ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 border-amber-500/30 text-amber-500"
                          >
                            Read-Only
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="text-[10px] px-1.5 py-0"
                          >
                            Read &amp; Write
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {format(new Date(key.createdAt), 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {key.lastUsedAt ? (
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {format(new Date(key.lastUsedAt), 'MMM d, HH:mm')}
                        </div>
                      ) : (
                        'Never'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() =>
                          setKeyToRevoke({
                            id: key.id,
                            name: key.name,
                            prefix: key.prefix,
                          })
                        }
                        aria-label={`Revoke API key ${key.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </section>

      {/* Revoke API Key Confirmation Dialog */}
      <AlertDialog
        open={keyToRevoke !== null}
        onOpenChange={(open) => {
          if (!open && !revokingKey) {
            setKeyToRevoke(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke API key?</AlertDialogTitle>
            <AlertDialogDescription>
              This will immediately revoke{' '}
              <strong className="font-medium text-foreground">
                {keyToRevoke?.name}
              </strong>{' '}
              (
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">
                {keyToRevoke?.prefix}…
              </code>
              ). Any MCP clients using this key will lose access. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revokingKey}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={revokingKey}
              onClick={(event) => {
                event.preventDefault();
                if (keyToRevoke) {
                  void revokeKey({ variables: { id: keyToRevoke.id } });
                }
              }}
            >
              {revokingKey ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Revoking...
                </>
              ) : (
                'Revoke Key'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Generated Key Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New API Key Generated</DialogTitle>
            <DialogDescription>
              Copy this key and save it somewhere secure.{' '}
              <strong>You won&apos;t be able to see it again!</strong>
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4 py-2">
            <div className="flex items-center space-x-2 bg-muted p-4 rounded-lg border border-primary/10">
              <code className="flex-1 font-mono text-sm break-all select-all">
                {generatedKey}
              </code>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => generatedKey && copyToClipboard(generatedKey)}
                aria-label="Copy API key to clipboard"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-green-500" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
            <div className="space-y-4 pt-2">
              <div className="p-3 rounded bg-blue-500/10 border border-blue-500/20 text-xs text-blue-500">
                <strong>How to use:</strong> Add this key to your MCP config
                headers as{' '}
                <code className="font-bold">
                  &quot;Authorization&quot;: &quot;Bearer lyx_live_...&quot;
                </code>
              </div>
            </div>
          </DialogBody>
          <DialogFooter className="sm:justify-start">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsDialogOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
