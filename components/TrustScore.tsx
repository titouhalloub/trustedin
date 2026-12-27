import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface TrustScoreProps {
  score: number;
}

const TrustScore = ({ score }: TrustScoreProps) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Trust Score</CardTitle>
      </CardHeader>
      <CardContent className="text-center">
        <div className="text-5xl font-semibold text-link">{score}</div>
        <p className="text-sm text-muted-foreground">out of 100</p>
      </CardContent>
    </Card>
  );
};

export default TrustScore;